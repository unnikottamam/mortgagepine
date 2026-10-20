"""Document-checklist helpers (Phase 3 — client portal)."""

from __future__ import annotations

from app.models import ChecklistItem, Document, DocumentStatus

# A sensible Canadian mortgage starter checklist, seeded on demand (per applicant).
# ID follows FINTRAC's government-issued photo-ID method; income/assets are the
# usual broker asks. Agents can rename/add/remove.
DEFAULT_ITEMS: list[tuple[str, str]] = [
    ("Government-issued photo ID (driver's licence or passport)", "ID"),
    ("Proof of current address", "ID"),
    ("Most recent pay stub", "PAYSTUB"),
    ("T4 (most recent year)", "T4"),
    ("Notice of Assessment (NOA)", "NOA"),
    ("90-day bank statement", "BANK_STATEMENT"),
]

# Friendly default label per document type when the agent doesn't name it.
DEFAULT_LABELS: dict[str, str] = {
    "PAYSTUB": "Pay stub",
    "T4": "T4 slip",
    "NOA": "Notice of Assessment",
    "BANK_STATEMENT": "Bank statement",
    "ID": "Government-issued photo ID",
    "OTHER": "Supporting document",
}


def default_label(doc_type: str) -> str:
    return DEFAULT_LABELS.get(doc_type, "Supporting document")


def status_for(document: Document | None) -> str:
    """Derive a checklist item's status from its linked document."""
    if document is None:
        return "MISSING"
    if document.status == DocumentStatus.CONFIRMED:
        return "CONFIRMED"
    return "UPLOADED"


def item_view(
    item: ChecklistItem,
    document: Document | None,
    *,
    applicant_name: str | None = None,
    client_safe: bool = False,
) -> dict:
    """Shape a ChecklistItem (+ its document) for API output.

    `applicant_name` is the resolved name for `applicant_contact_id` (falls back
    to the legacy free-text `applicant`). `client_safe=True` omits the filename
    so the client portal only reveals that a document is on file, not contents."""
    return {
        "id": item.id,
        "label": item.label,
        "doc_type": item.doc_type.value,
        "required": item.required,
        "applicant_contact_id": item.applicant_contact_id,
        "applicant_name": applicant_name or item.applicant,
        "status": status_for(document),
        "document_id": document.id if document else None,
        "filename": None if client_safe else (document.filename if document else None),
    }
