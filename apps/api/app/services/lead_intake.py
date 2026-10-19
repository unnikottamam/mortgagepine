"""Normalize inbound ad-platform lead webhooks into our Lead shape.

Supports three payload shapes:
- generic — our own flat JSON: {name, email, phone, message, source}
- meta    — Meta (Facebook/Instagram) Lead Ads `field_data`:
            {"field_data": [{"name": "email", "values": ["a@b.com"]}, ...]}
            (the already-resolved form fields, as delivered by Meta's test tool
            or a Zapier/Make bridge; raw leadgen webhooks that carry only a
            leadgen_id need a Graph API fetch + app credentials — deferred)
- google  — Google Lead Form extensions `user_column_data`:
            {"user_column_data": [{"column_id": "EMAIL", "string_value": "..."}]}
"""

from __future__ import annotations

from typing import Any

NormalizedLead = dict[str, str | None]

# map a lowercase field key -> our canonical field
_FIELD_ALIASES = {
    "email": "email",
    "work_email": "email",
    "phone": "phone",
    "phone_number": "phone",
    "full_name": "name",
    "name": "name",
    "message": "message",
    "comments": "message",
}


def _first(values: Any) -> str | None:
    if isinstance(values, list):
        return str(values[0]).strip() if values else None
    if values is None:
        return None
    return str(values).strip()


def _assemble_name(parts: dict[str, str | None]) -> str | None:
    if parts.get("name"):
        return parts["name"]
    fn, ln = parts.get("first_name"), parts.get("last_name")
    joined = " ".join(p for p in (fn, ln) if p)
    return joined or None


def _from_pairs(pairs: list[tuple[str, str | None]]) -> dict[str, str | None]:
    out: dict[str, str | None] = {}
    for raw_key, value in pairs:
        key = (raw_key or "").strip().lower()
        if key in ("first_name", "last_name") and value:
            out[key] = value.strip()
        else:
            canon = _FIELD_ALIASES.get(key)
            if canon and value and not out.get(canon):
                out[canon] = value.strip()
    return out


def normalize(platform: str, payload: dict[str, Any]) -> NormalizedLead:
    """Return {name, email, phone, message, source} (values may be None)."""
    platform = (platform or "generic").lower()

    if platform == "meta":
        pairs = [
            (f.get("name", ""), _first(f.get("values")))
            for f in payload.get("field_data", [])
            if isinstance(f, dict)
        ]
        fields = _from_pairs(pairs)
        source = "facebook"
    elif platform == "google":
        pairs = [
            (c.get("column_id") or c.get("column_name") or "", _first(c.get("string_value")))
            for c in payload.get("user_column_data", [])
            if isinstance(c, dict)
        ]
        fields = _from_pairs(pairs)
        source = "google_ads"
    else:  # generic
        fields = {
            "name": _first(payload.get("name")),
            "email": _first(payload.get("email")),
            "phone": _first(payload.get("phone")),
            "message": _first(payload.get("message")),
            "first_name": _first(payload.get("first_name")),
            "last_name": _first(payload.get("last_name")),
        }
        source = _first(payload.get("source")) or "webhook"

    return {
        "name": _assemble_name(fields),
        "email": fields.get("email"),
        "phone": fields.get("phone"),
        "message": fields.get("message"),
        "source": source,
    }
