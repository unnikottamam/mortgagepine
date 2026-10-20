"""Tiny {{merge_field}} renderer for email templates (Phase 2)."""

from __future__ import annotations

import re

_FIELD = re.compile(r"\{\{\s*(\w+)\s*\}\}")

# Built-in signature used when an org hasn't set its own. May use merge fields.
DEFAULT_SIGNATURE = "Warm regards,\n{{agent}}\n{{broker}}"


def render(text: str, context: dict[str, str]) -> str:
    """Replace {{ key }} with context[key] (missing keys render empty)."""
    return _FIELD.sub(lambda m: str(context.get(m.group(1), "")), text or "")


def signature_context(base: dict[str, str], org_signature: str | None) -> dict[str, str]:
    """Return `base` plus a rendered `signature` field (so bodies can use
    {{signature}}). The signature template itself may contain {{agent}} etc."""
    ctx = dict(base)
    ctx["signature"] = render(org_signature or DEFAULT_SIGNATURE, ctx)
    return ctx
