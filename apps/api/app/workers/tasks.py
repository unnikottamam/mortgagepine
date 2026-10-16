from __future__ import annotations

from app.workers.celery_app import celery_app


@celery_app.task(name="documents.extract", bind=True, max_retries=3)
def extract_document(self, document_id: str) -> dict:
    """Phase 6: pull the uploaded document, run Claude vision, persist a DRAFT
    extraction for agent review. Stubbed now — wiring is Phase 6.

    Returns a status dict; nothing here feeds a financial decision until an
    agent confirms the extracted fields (PLAN.md §11).
    """
    # TODO(Phase 6): fetch from object storage, call Anthropic (Claude vision)
    # with a strict JSON schema, store DocumentExtraction(status="pending").
    return {"document_id": document_id, "status": "stubbed", "phase": 6}


@celery_app.task(name="leads.notify", bind=True)
def notify_new_lead(self, lead_id: str) -> dict:
    """Phase 2: send instant auto-reply + notify the assigned agent."""
    # TODO(Phase 2): email via provider adapter; in-app notification.
    return {"lead_id": lead_id, "status": "stubbed", "phase": 2}
