"""Lead routing: assign incoming leads to the least-loaded agent (Phase 2)."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Lead, User


def pick_assignee(db: Session, organization_id: str) -> str | None:
    """Return the org user with the fewest assigned leads (self-balancing)."""
    users = db.execute(
        select(User).where(User.organization_id == organization_id)
    ).scalars().all()
    if not users:
        return None
    counts = dict(
        db.execute(
            select(Lead.assignee_id, func.count())
            .where(Lead.organization_id == organization_id, Lead.assignee_id.is_not(None))
            .group_by(Lead.assignee_id)
        ).all()
    )
    return min(users, key=lambda u: counts.get(u.id, 0)).id
