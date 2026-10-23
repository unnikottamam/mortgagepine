"""Drip sequence enrollment + processing (Phase 2).

A step sends a templated email to the contact and logs it on the timeline;
`process_due` is run periodically by the Celery beat task.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import (
    Activity,
    ActivityType,
    Contact,
    EmailTemplate,
    EnrollmentStatus,
    Organization,
    Sequence,
    SequenceEnrollment,
    SequenceStep,
    User,
)
from app.services import email as email_service
from app.services import email_render, templating
from app.services import sms as sms_service


def enroll(db: Session, sequence: Sequence, contact_id: str) -> SequenceEnrollment | None:
    """Enroll a contact in a sequence (idempotent per active enrollment)."""
    existing = db.execute(
        select(SequenceEnrollment).where(
            SequenceEnrollment.sequence_id == sequence.id,
            SequenceEnrollment.contact_id == contact_id,
            SequenceEnrollment.status == EnrollmentStatus.ACTIVE,
        )
    ).scalar_one_or_none()
    if existing is not None:
        return existing

    steps = sequence.steps
    enrollment = SequenceEnrollment(
        organization_id=sequence.organization_id,
        sequence_id=sequence.id,
        contact_id=contact_id,
        current_step=0,
    )
    if not steps:
        enrollment.status = EnrollmentStatus.COMPLETED
        enrollment.next_run_at = None
    else:
        enrollment.next_run_at = datetime.now(UTC) + timedelta(hours=steps[0].delay_hours)
    db.add(enrollment)
    return enrollment


def _send_step(db: Session, enrollment: SequenceEnrollment, step: SequenceStep) -> None:
    contact = db.get(Contact, enrollment.contact_id)
    tpl = db.get(EmailTemplate, step.template_id)
    if contact is None or tpl is None:
        return
    org = db.get(Organization, enrollment.organization_id)
    owner = db.get(User, contact.owner_id) if contact.owner_id else None
    allow = bool(org and org.allow_agent_branding)
    brand, sig_src, use_agent_photo = email_render.resolve_brand(org, owner, allow)
    base_ctx = {
        **templating.org_context(brand),
        "first_name": contact.first_name or "",
        "last_name": contact.last_name or "",
        "full_name": " ".join(filter(None, [contact.first_name, contact.last_name])),
        "email": contact.email or "",
        "agent": (owner.name or owner.email) if owner else (org.name if org else ""),
    }

    # SMS channel: render the template body as plain text, send to the contact's
    # phone, and log an SMS activity. No subject/HTML/signature for SMS.
    if step.channel == "SMS":
        if not contact.phone:
            return
        sms_body = templating.render(tpl.body, {**base_ctx, "signature": ""})
        if sms_service.send_sms(contact.phone, sms_body):
            db.add(
                Activity(
                    organization_id=enrollment.organization_id,
                    contact_id=enrollment.contact_id,
                    type=ActivityType.SMS,
                    body=f"Sequence SMS: {tpl.name}",
                )
            )
        return

    if not contact.email:
        return
    subject = templating.render(tpl.subject, base_ctx)
    body = templating.render(tpl.body, {**base_ctx, "signature": ""})
    sig_text = (
        templating.render(sig_src or templating.DEFAULT_SIGNATURE, base_ctx)
        if templating.has_signature(tpl.body)
        else None
    )
    base = settings.web_base_url
    oid = enrollment.organization_id
    logo_url = f"{base}/api/org-logo/{oid}" if (org and org.has_logo) else None
    if use_agent_photo and owner is not None:
        person_url = f"{base}/api/agent-photo/{owner.id}"
    else:
        person_url = f"{base}/api/org-photo/{oid}" if (org and org.has_person_image) else None
    html_body = email_render.render_email_html(body, brand, logo_url, person_url, sig_text)
    if email_service.send_email(contact.email, subject, html_body):
        db.add(
            Activity(
                organization_id=enrollment.organization_id,
                contact_id=enrollment.contact_id,
                type=ActivityType.EMAIL,
                body=f"Sequence email: {subject}",
            )
        )


def process_due(db: Session, now: datetime | None = None) -> int:
    """Fire every due enrollment step; advance or complete. Returns steps sent."""
    now = now or datetime.now(UTC)
    due = db.execute(
        select(SequenceEnrollment).where(
            SequenceEnrollment.status == EnrollmentStatus.ACTIVE,
            SequenceEnrollment.next_run_at.is_not(None),
            SequenceEnrollment.next_run_at <= now,
        )
    ).scalars().all()

    sent = 0
    for e in due:
        seq = db.get(Sequence, e.sequence_id)
        steps = seq.steps if seq else []
        if e.current_step >= len(steps):
            e.status = EnrollmentStatus.COMPLETED
            e.next_run_at = None
            continue
        _send_step(db, e, steps[e.current_step])
        sent += 1
        e.current_step += 1
        if e.current_step >= len(steps):
            e.status = EnrollmentStatus.COMPLETED
            e.next_run_at = None
        else:
            e.next_run_at = now + timedelta(hours=steps[e.current_step].delay_hours)

    db.commit()
    return sent
