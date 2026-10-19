"""Derive an estimated annual income from a contact's CONFIRMED documents.

Only confirmed (agent-reviewed) documents are used — never raw AI extractions
(human-in-the-loop, PLAN.md §11). Priority: T4 > NOA > pay stub (annualized).
"""

from __future__ import annotations

from collections.abc import Iterable

from app.models import Document, DocumentStatus, DocumentType

_FREQ_MULTIPLIER = {
    "weekly": 52,
    "biweekly": 26,
    "bi-weekly": 26,
    "semimonthly": 24,
    "semi-monthly": 24,
    "monthly": 12,
    "annual": 1,
    "annually": 1,
    "yearly": 1,
}


def _num(value: object) -> float | None:
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        cleaned = value.replace(",", "").replace("$", "").strip()
        try:
            return float(cleaned)
        except ValueError:
            return None
    return None


def annual_income_from_documents(
    documents: Iterable[Document],
) -> tuple[float | None, str | None]:
    """Return (annual_income, source_label) or (None, None) if undeterminable."""
    confirmed = [
        d for d in documents if d.status == DocumentStatus.CONFIRMED and d.extracted
    ]

    for d in confirmed:
        if d.doc_type == DocumentType.T4:
            v = _num(d.extracted.get("employment_income"))
            if v:
                year = d.extracted.get("tax_year")
                return round(v, 2), f"T4{f' {year}' if year else ''}"

    for d in confirmed:
        if d.doc_type == DocumentType.NOA:
            v = _num(d.extracted.get("total_income"))
            if v:
                year = d.extracted.get("tax_year")
                return round(v, 2), f"Notice of Assessment{f' {year}' if year else ''}"

    for d in confirmed:
        if d.doc_type == DocumentType.PAYSTUB:
            gross = _num(d.extracted.get("gross_pay"))
            freq = str(d.extracted.get("pay_frequency") or "").lower().strip()
            mult = _FREQ_MULTIPLIER.get(freq)
            if gross and mult:
                return round(gross * mult, 2), f"pay stub ({freq})"

    return None, None
