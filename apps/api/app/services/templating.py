"""Tiny {{merge_field}} renderer for email templates (Phase 2)."""

from __future__ import annotations

import re

_FIELD = re.compile(r"\{\{\s*(\w+)\s*\}\}")


def render(text: str, context: dict[str, str]) -> str:
    """Replace {{ key }} with context[key] (missing keys render empty)."""
    return _FIELD.sub(lambda m: str(context.get(m.group(1), "")), text or "")
