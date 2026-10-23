from __future__ import annotations

from app.workers.celery_app import celery_app


@celery_app.task(name="documents.extract", bind=True, max_retries=2)
def extract_document(self, document_id: str) -> dict:
    """Phase 6: extract fields from an uploaded document, off the request path.

    Reads the stored file, runs Claude-vision extraction, and writes a DRAFT
    result for agent review. Never trusted until an agent confirms (PLAN.md §11).
    Imports are local so importing this module stays cheap for the API.
    """
    from app.db.base import SessionLocal
    from app.models import Document, DocumentStatus
    from app.services import extraction, storage

    db = SessionLocal()
    try:
        doc = db.get(Document, document_id)
        if doc is None:
            return {"document_id": document_id, "status": "missing"}
        try:
            data = storage.read_file(doc.storage_key)
        except OSError:
            doc.status = DocumentStatus.FAILED
            db.commit()
            return {"document_id": document_id, "status": "FAILED", "reason": "file_missing"}

        status_str, fields = extraction.run_extraction(
            data, doc.content_type, doc.doc_type.value
        )
        doc.status = DocumentStatus(status_str)
        doc.extracted = fields or None
        db.commit()
        return {"document_id": document_id, "status": status_str}
    finally:
        db.close()


@celery_app.task(name="sequences.process", bind=True)
def process_sequences(self) -> dict:
    """Beat task: send any due drip-sequence steps."""
    from app.db.base import SessionLocal
    from app.services import sequences

    db = SessionLocal()
    try:
        sent = sequences.process_due(db)
        return {"status": "ok", "sent": sent}
    finally:
        db.close()


@celery_app.task(name="deals.renewal_nudge", bind=True)
def send_renewal_nudges(self) -> dict:
    """Beat task: nudge clients whose mortgage term matures soon to review their
    rate before renewal (email + SMS). One nudge per renewal cycle."""
    from app.db.base import SessionLocal
    from app.services import renewals

    db = SessionLocal()
    try:
        return {"status": "ok", "nudged": renewals.process_due(db)}
    finally:
        db.close()


@celery_app.task(name="events.relay", bind=True)
def relay_events(self) -> dict:
    """Beat task: publish unsent transactional-outbox rows to Kafka.

    Reliable publishing for the event backbone — writers commit an outbox row
    with their state change, and this drains it. A no-op (logs) when no broker
    is configured. See docs/kafka.md.
    """
    from app.db.base import SessionLocal
    from app.services import events

    db = SessionLocal()
    try:
        return {"status": "ok", "published": events.relay_outbox(db)}
    finally:
        db.close()


@celery_app.task(name="meetings.remind", bind=True)
def send_meeting_reminders(self) -> dict:
    """Beat task: two reminders per meeting — a 24h heads-up and a near one whose
    lead time is the org's `reminder_lead_minutes` setting."""
    from datetime import UTC, datetime

    from sqlalchemy import select

    from app.db.base import SessionLocal
    from app.models import Meeting, Organization
    from app.services import email
    from app.services import sms as sms_service

    now = datetime.now(UTC)
    db = SessionLocal()
    try:
        # Any upcoming meeting still missing at least one reminder.
        upcoming = db.execute(
            select(Meeting).where(
                Meeting.start_at > now,
                (Meeting.reminder_sent_at.is_(None))
                | (Meeting.reminder2_sent_at.is_(None)),
            )
        ).scalars().all()
        sent = 0
        org_cache: dict[str, tuple[int, str]] = {}  # org_id -> (lead_min, tz_name)
        for m in upcoming:
            cached = org_cache.get(m.organization_id)
            if cached is None:
                org = db.get(Organization, m.organization_id)
                cached = (org.reminder_lead_minutes if org else 60, org.timezone if org else "America/Toronto")
                org_cache[m.organization_id] = cached
            lead_min, tz_name = cached
            mins_out = (m.start_at - now).total_seconds() / 60

            # 24h heads-up
            if m.reminder2_sent_at is None and mins_out <= 24 * 60:
                _remind(db, email, sms_service, m, "Tomorrow", tz_name)
                m.reminder2_sent_at = now
                sent += 1
            # near reminder at the org's configured lead time
            if m.reminder_sent_at is None and mins_out <= lead_min:
                _remind(db, email, sms_service, m, "Soon", tz_name)
                m.reminder_sent_at = now
                sent += 1
        db.commit()
        return {"status": "ok", "reminded": sent}
    finally:
        db.close()


def _remind(db, email, sms_service, meeting, label: str, tz_name: str) -> None:
    """Remind the meeting's contact by email and (when they have a phone) SMS.

    SMS actually sends only when Twilio is configured (else it logs) — so
    configuring Twilio is the opt-in. The time is shown in the org's timezone.
    """
    from app.models import Contact
    from app.services import scheduling

    contact = db.get(Contact, meeting.contact_id)
    if contact is None:
        return
    local = meeting.start_at.astimezone(scheduling.tz(tz_name))
    when = local.strftime("%a %b %-d, %-I:%M %p")
    if contact.email:
        email.send_email(
            contact.email,
            f"Reminder ({label}): {meeting.title}",
            f"<p>This is a reminder for your upcoming meeting: <strong>{meeting.title}</strong> on {when}.</p>",
        )
    if contact.phone:
        sms_service.send_sms(
            contact.phone,
            f"Reminder: {meeting.title} on {when}. Reply here with any questions.",
        )


@celery_app.task(name="leads.notify", bind=True)
def notify_new_lead(self, lead_id: str) -> dict:
    """Phase 2: instant auto-reply to the lead + notify the org's agents."""
    from sqlalchemy import select

    from app.db.base import SessionLocal
    from app.models import Lead, Organization, User
    from app.services import email

    db = SessionLocal()
    try:
        lead = db.get(Lead, lead_id)
        if lead is None:
            return {"lead_id": lead_id, "status": "missing"}
        org = db.get(Organization, lead.organization_id)
        org_name = org.name if org else "your mortgage broker"

        auto_reply = False
        if lead.email:
            auto_reply = email.send_email(
                lead.email,
                f"Thanks for reaching out to {org_name}",
                f"<p>Hi {lead.name or 'there'},</p>"
                f"<p>Thanks for your inquiry — a mortgage advisor at {org_name} will "
                f"be in touch shortly.</p>",
            )

        users = db.execute(
            select(User).where(User.organization_id == lead.organization_id)
        ).scalars().all()
        notified = 0
        detail = (
            f"<p>New {lead.source or 'website'} lead.</p>"
            f"<ul><li>Name: {lead.name or '—'}</li>"
            f"<li>Email: {lead.email or '—'}</li>"
            f"<li>Phone: {lead.phone or '—'}</li></ul>"
            f"<p>{lead.message or ''}</p>"
        )
        for u in users:
            if email.send_email(u.email, f"New lead: {lead.name or 'Website inquiry'}", detail):
                notified += 1

        return {
            "lead_id": lead_id,
            "status": "ok",
            "auto_reply": auto_reply,
            "agents_notified": notified,
        }
    finally:
        db.close()


@celery_app.task(name="documents.purge", bind=True)
def purge_deleted_documents(self) -> dict:
    """Beat task: permanently delete documents soft-deleted (superseded/removed)
    more than 10 days ago — both the stored file and the row."""
    from datetime import UTC, datetime, timedelta

    from sqlalchemy import select

    from app.db.base import SessionLocal
    from app.models import Document
    from app.services import storage

    cutoff = datetime.now(UTC) - timedelta(days=10)
    db = SessionLocal()
    try:
        due = db.execute(
            select(Document).where(
                Document.deleted_at.is_not(None), Document.deleted_at < cutoff
            )
        ).scalars().all()
        purged = 0
        for doc in due:
            storage.delete_file(doc.storage_key)
            db.delete(doc)
            purged += 1
        db.commit()
        return {"status": "ok", "purged": purged}
    finally:
        db.close()
