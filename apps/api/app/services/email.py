"""Email sending. Resend when configured (free tier), else logs to console so
nothing is silently dropped in dev. Swappable provider behind one function
(PLAN.md §5.1). Never log message bodies that may contain PII."""

from __future__ import annotations

import logging

import httpx

from app.core.config import settings

logger = logging.getLogger("mortgagepine.email")


def send_email(
    to: str,
    subject: str,
    html: str,
    from_addr: str | None = None,
    attachments: list[dict] | None = None,
) -> bool:
    """Send an email. Returns True if sent or logged (dev), False on send error.

    `attachments`: list of {"filename": str, "content": base64 str, "content_type": str}.
    """
    sender = from_addr or settings.email_from
    if not settings.resend_api_key:
        logger.info("[email:dev] (no RESEND_API_KEY) to=%s subject=%r — logged, not sent", to, subject)
        return True
    try:
        payload: dict = {"from": sender, "to": [to], "subject": subject, "html": html}
        if attachments:
            payload["attachments"] = attachments
        resp = httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {settings.resend_api_key}"},
            json=payload,
            timeout=10,
        )
        resp.raise_for_status()
        return True
    except Exception:
        logger.exception("email send failed to=%s subject=%r", to, subject)
        return False
