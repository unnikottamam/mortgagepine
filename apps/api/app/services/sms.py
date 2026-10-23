"""SMS sending. Twilio when configured, else logs to console so nothing is
silently dropped in dev (mirrors services/email.py). Swappable provider behind
one function. Never log message bodies — they may contain PII."""

from __future__ import annotations

import logging

import httpx

from app.core.config import settings

logger = logging.getLogger("mortgagepine.sms")


def send_sms(to: str, body: str) -> bool:
    """Send an SMS. Returns True if sent or logged (dev), False on send error.

    Uses the Twilio REST API over httpx (no extra SDK dependency). When Twilio
    isn't configured it logs (length only, never the body) and returns True.
    """
    if not to:
        return False
    if not settings.sms_enabled:
        logger.info("[sms:dev] (no TWILIO creds) to=%s len=%d — logged, not sent", to, len(body or ""))
        return True
    try:
        resp = httpx.post(
            f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_account_sid}/Messages.json",
            data={"From": settings.twilio_from_number, "To": to, "Body": body},
            auth=(settings.twilio_account_sid, settings.twilio_auth_token),
            timeout=10,
        )
        resp.raise_for_status()
        return True
    except Exception:
        logger.exception("sms send failed to=%s", to)
        return False
