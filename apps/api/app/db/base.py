from __future__ import annotations

from collections.abc import Iterator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import settings
from app.db.mixins import UserStampMixin

engine = create_engine(settings.database_url, pool_pre_ping=True, future=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    """Base class for all ORM models."""


def set_session_actor(session: Session, user_id: str | None) -> None:
    """Record the acting user on the session so writes get stamped.

    Stored on `session.info` (not a ContextVar) because FastAPI runs sync
    dependencies/endpoints in a threadpool where a ContextVar set in the
    dependency doesn't reach the endpoint's flush — but they share the session."""
    session.info["actor_id"] = user_id


@event.listens_for(SessionLocal, "before_flush")
def _stamp_actor(session: Session, _flush_context, _instances) -> None:
    """Fill created_by_id / updated_by_id from the session's acting user.

    Centralized so no endpoint has to set them by hand. Only fills blanks, so an
    explicit value (e.g. an import) is respected; leaves NULL when there's no
    user (public / seed / system)."""
    uid = session.info.get("actor_id")
    if uid is None:
        return
    for obj in session.new:
        if isinstance(obj, UserStampMixin):
            if getattr(obj, "created_by_id", None) is None:
                obj.created_by_id = uid
            if getattr(obj, "updated_by_id", None) is None:
                obj.updated_by_id = uid
    for obj in session.dirty:
        if isinstance(obj, UserStampMixin) and session.is_modified(
            obj, include_collections=False
        ):
            obj.updated_by_id = uid


def get_db() -> Iterator[Session]:
    """FastAPI dependency: a request-scoped DB session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
