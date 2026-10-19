from app.core.config import settings
from app.services import email


def test_console_fallback_returns_true_when_unconfigured(monkeypatch):
    monkeypatch.setattr(settings, "resend_api_key", "")
    # No network call; logs and reports handled.
    assert email.send_email("someone@example.com", "Hi", "<p>body</p>") is True
