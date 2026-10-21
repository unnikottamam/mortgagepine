from __future__ import annotations

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.db.base import get_db, set_session_actor
from app.models import Role, User

bearer = HTTPBearer(auto_error=False)


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    if creds is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="not authenticated")
    payload = decode_access_token(creds.credentials)
    if payload is None or "sub" not in payload:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="invalid token")
    user = db.get(User, payload["sub"])
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="user not found")
    # Record the acting user on this request's session for created_by/updated_by.
    set_session_actor(db, user.id)
    return user


def require_org(user: User, organization_id: str) -> None:
    """Enforce that the authenticated user belongs to the org in the path."""
    if user.organization_id != organization_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="wrong organization")


def is_admin(user: User) -> bool:
    """OWNER/ADMIN see all leads, including unowned ones. (Not to be confused with
    a platform admin — that's a cross-tenant operator, handled separately.)"""
    return user.role in (Role.OWNER, Role.ADMIN)


def agent_sees_all(user: User, org) -> bool:
    """Whether this user may see the whole brokerage's book (leads/contacts/deals/
    meetings) rather than only records they own. Admins always may — the brokerage
    and its principal broker are legally required to supervise every agent's files.
    A plain agent may only when the brokerage's policy is `agent_data_scope == "org"`.
    """
    if is_admin(user):
        return True
    return bool(org is not None and getattr(org, "agent_data_scope", "own") == "org")


def require_admin(user: User, organization_id: str) -> None:
    """Org membership + an OWNER/ADMIN role (for sensitive views like the audit log)."""
    require_org(user, organization_id)
    if user.role not in (Role.OWNER, Role.ADMIN):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="requires an admin role"
        )


def require_platform(user: User = Depends(get_current_user)) -> User:
    """Gate a route to MortgagePine platform staff (cross-tenant). Deliberately
    separate from brokerage roles — a tenant OWNER is not a platform admin."""
    if not user.is_platform_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="platform operators only"
        )
    return user
