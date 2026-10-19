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


@celery_app.task(name="meetings.remind", bind=True)
def send_meeting_reminders(self) -> dict:
    """Beat task: email a reminder for meetings starting within the next hour."""
    from datetime import UTC, datetime, timedelta

    from sqlalchemy import select

    from app.db.base import SessionLocal
    from app.models import Contact, Meeting
    from app.services import email

    now = datetime.now(UTC)
    window = now + timedelta(hours=1)
    db = SessionLocal()
    try:
        due = db.execute(
            select(Meeting).where(
                Meeting.reminder_sent_at.is_(None),
                Meeting.start_at > now,
                Meeting.start_at <= window,
            )
        ).scalars().all()
        sent = 0
        for m in due:
            contact = db.get(Contact, m.contact_id)
            if contact and contact.email:
                email.send_email(
                    contact.email,
                    f"Reminder: {m.title}",
                    f"<p>This is a reminder for your upcoming meeting: {m.title}.</p>",
                )
                sent += 1
            m.reminder_sent_at = now
        db.commit()
        return {"status": "ok", "reminded": sent}
    finally:
        db.close()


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
