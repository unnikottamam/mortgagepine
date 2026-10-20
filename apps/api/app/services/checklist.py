"""Document-checklist helpers (Phase 3 — client portal)."""

from __future__ import annotations

from app.models import ChecklistItem, Document, DocumentStatus

# A sensible Canadian mortgage starter checklist, seeded on demand.
DEFAULT_ITEMS: list[tuple[str, str]] = [
    ("Government photo ID", "ID"),
    ("Most recent pay stub", "PAYSTUB"),
    ("T4 (most recent year)", "T4"),
    ("Notice of Assessment (NOA)", "NOA"),
    ("90-day bank statement", "BANK_STATEMENT"),
]


def status_for(document: Document | None) -> str:
    """Derive a checklist item's status from its linked document."""
    if document is None:
        return "MISSING"
    if document.status == DocumentStatus.CONFIRMED:
        return "CONFIRMED"
    return "UPLOADED"


def item_view(item: ChecklistItem, document: Document | None) -> dict:
    """Shape a ChecklistItem (+ its document) for API output."""
    return {
        "id": item.id,
        "label": item.label,
        "doc_type": item.doc_type.value,
        "required": item.required,
        "status": status_for(document),
        "document_id": document.id if document else None,
        "filename": document.filename if document else None,
    }
