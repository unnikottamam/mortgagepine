"""Tiny {{merge_field}} renderer for email templates (Phase 2)."""

from __future__ import annotations

import re

_FIELD = re.compile(r"\{\{\s*(\w+)\s*\}\}")

# Built-in signature used when an org hasn't set its own. May use merge fields.
DEFAULT_SIGNATURE = "Warm regards,\n{{agent}}\n{{broker}}"


def render(text: str, context: dict[str, str]) -> str:
    """Replace {{ key }} with context[key] (missing keys render empty)."""
    return _FIELD.sub(lambda m: str(context.get(m.group(1), "")), text or "")


def has_signature(text: str | None) -> bool:
    """Whether the text opts into the signature block via {{signature}}."""
    return bool(re.search(r"\{\{\s*signature\s*\}\}", text or ""))


# Merge fields available everywhere templates render (for UI hints / docs).
MERGE_FIELDS = [
    "first_name", "last_name", "full_name", "email", "broker", "agent",
    "website", "linkedin", "facebook", "instagram", "twitter", "signature",
]


def org_context(org) -> dict[str, str]:
    """Org-level merge fields (broker name + social/web links). Duck-typed on the
    Organization so templating stays model-agnostic."""
    g = lambda a: (getattr(org, a, None) or "") if org else ""
    return {
        "broker": g("name"),
        "website": g("social_website"),
        "linkedin": g("social_linkedin"),
        "facebook": g("social_facebook"),
        "instagram": g("social_instagram"),
        "twitter": g("social_twitter"),
    }


def signature_context(base: dict[str, str], org_signature: str | None) -> dict[str, str]:
    """Return `base` plus a rendered `signature` field (so bodies can use
    {{signature}}). The signature template itself may contain {{agent}} etc."""
    ctx = dict(base)
    ctx["signature"] = render(org_signature or DEFAULT_SIGNATURE, ctx)
    return ctx
