"""Shared audit columns for every domain table.

Best-practice audit trail on each row: when it was created/updated and by whom.
- created_at / updated_at are DB-managed (server defaults + onupdate).
- created_by_id / updated_by_id point at the acting user; they're NULLABLE because
  some writes have no user (public lead capture, self-booking, the seed, system
  jobs) and are recorded as a system action. They're populated centrally by a
  before_flush listener (app/db/base.py) from the request's current user, so
  endpoints don't each have to remember to set them.

AuditLog intentionally does NOT use these — it is itself the immutable audit
trail and already carries actor_id / actor_email.
"""
from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, func
from sqlalchemy.orm import Mapped, declared_attr, mapped_column


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class UserStampMixin:
    @declared_attr
    def created_by_id(cls) -> Mapped[str | None]:
        return mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    @declared_attr
    def updated_by_id(cls) -> Mapped[str | None]:
        return mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)


class AuditMixin(TimestampMixin, UserStampMixin):
    """created_at + updated_at + created_by_id + updated_by_id."""
