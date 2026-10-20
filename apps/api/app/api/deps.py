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
    """OWNER/ADMIN are 'super admins': they see all leads, including unowned ones."""
    return user.role in (Role.OWNER, Role.ADMIN)


def require_admin(user: User, organization_id: str) -> None:
    """Org membership + an OWNER/ADMIN role (for sensitive views like the audit log)."""
    require_org(user, organization_id)
    if user.role not in (Role.OWNER, Role.ADMIN):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="requires an admin role"
        )
