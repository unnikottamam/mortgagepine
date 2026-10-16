"""Document field extraction via Claude vision (Phase 6).

The extracted values are a DRAFT for agent review — never trusted for a
financial decision until confirmed (PLAN.md §11). Runs only when an
ANTHROPIC_API_KEY is configured; otherwise the agent enters fields manually.
"""

from __future__ import annotations

import base64
import json
import re

from app.core.config import settings

# What to pull per document type. Kept minimal; we deliberately do NOT extract
# full ID/account numbers (PII minimization, PLAN.md §7.1).
_PROMPTS: dict[str, str] = {
    "PAYSTUB": (
        "Extract from this pay stub as JSON with keys: employer, pay_period_start, "
        "pay_period_end, pay_frequency, gross_pay, net_pay, ytd_gross. Use numbers "
        "for amounts (no currency symbols). Null if not present."
    ),
    "T4": (
        "Extract from this T4 as JSON with keys: employer, tax_year, "
        "employment_income (box 14). Numbers for amounts, null if absent."
    ),
    "NOA": (
        "Extract from this Notice of Assessment as JSON with keys: tax_year, "
        "total_income, rrsp_deduction_limit. Numbers for amounts, null if absent."
    ),
    "BANK_STATEMENT": (
        "Extract from this bank statement as JSON with keys: institution, "
        "period_start, period_end, closing_balance. Do NOT include the full account "
        "number. Numbers for amounts, null if absent."
    ),
    "ID": (
        "Extract from this ID document as JSON with keys: full_name, date_of_birth, "
        "expiry_date. Do NOT include the ID/licence number. Null if absent."
    ),
    "OTHER": "Extract the key fields from this document as a flat JSON object.",
}

_SYSTEM = (
    "You extract structured data from financial documents for a mortgage broker. "
    "Reply with ONLY a single JSON object and no prose. If the image is unreadable, "
    'reply {"_unreadable": true}.'
)


def _source_block(data: bytes, content_type: str | None) -> dict:
    b64 = base64.b64encode(data).decode()
    if (content_type or "").lower() == "application/pdf":
        return {
            "type": "document",
            "source": {"type": "base64", "media_type": "application/pdf", "data": b64},
        }
    media = content_type if content_type in ("image/png", "image/jpeg", "image/webp") else "image/jpeg"
    return {"type": "image", "source": {"type": "base64", "media_type": media, "data": b64}}


def _parse_json(text: str) -> dict:
    try:
        return json.loads(text)
    except Exception:  # noqa: BLE001
        m = re.search(r"\{.*\}", text, re.DOTALL)
        if m:
            try:
                return json.loads(m.group(0))
            except Exception:  # noqa: BLE001
                return {}
    return {}


def run_extraction(data: bytes, content_type: str | None, doc_type: str) -> tuple[str, dict]:
    """Return (status, extracted_fields). status in PENDING|EXTRACTED|FAILED."""
    if not settings.anthropic_api_key:
        return ("PENDING", {})  # not configured — agent enters fields manually
    try:
        import anthropic

        client = anthropic.Anthropic(api_key=settings.anthropic_api_key)
        prompt = _PROMPTS.get(doc_type, _PROMPTS["OTHER"])
        resp = client.messages.create(
            model=settings.anthropic_model,
            max_tokens=1500,
            system=_SYSTEM,
            messages=[
                {
                    "role": "user",
                    "content": [_source_block(data, content_type), {"type": "text", "text": prompt}],
                }
            ],
        )
        text = "".join(getattr(b, "text", "") for b in resp.content if getattr(b, "type", None) == "text")
        fields = _parse_json(text)
        return ("EXTRACTED", fields)
    except Exception:  # noqa: BLE001
        # Never leak document contents in logs.
        return ("FAILED", {"error": "extraction_failed"})
