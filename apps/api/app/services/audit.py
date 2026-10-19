"""Audit-trail recording (Phase 4).

Call `record(...)` from mutating endpoints to append an immutable, org-scoped
event. Keep summaries free of sensitive values (SSNs, bank/credit data) — this
trail is for *who did what*, not *what the data was*.
"""

from __future__ import annotations

from fastapi import Request
from sqlalchemy.orm import Session

from app.models import AuditLog, User


def _client_ip(request: Request | None) -> str | None:
    if request is None:
        return None
    # Respect a proxy's forwarded chain, else the direct peer.
    fwd = request.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else None


def record(
    db: Session,
    *,
    org_id: str,
    actor: User | None,
    action: str,
    summary: str,
    entity_type: str | None = None,
    entity_id: str | None = None,
    request: Request | None = None,
) -> AuditLog:
    """Append an audit event. Adds to the session; the caller commits."""
    entry = AuditLog(
        organization_id=org_id,
        actor_id=actor.id if actor else None,
        actor_email=(actor.email if actor else None),
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        summary=summary,
        ip=_client_ip(request),
    )
    db.add(entry)
    return entry
