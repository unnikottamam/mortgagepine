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


@celery_app.task(name="leads.notify", bind=True)
def notify_new_lead(self, lead_id: str) -> dict:
    """Phase 2: send instant auto-reply + notify the assigned agent."""
    # TODO(Phase 2): email via provider adapter; in-app notification.
    return {"lead_id": lead_id, "status": "stubbed", "phase": 2}
