from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.security import (
    create_access_token,
    decode_invite_token,
    hash_password,
    verify_password,
)
from app.db.base import get_db
from app.models import Organization, Role, User
from app.schemas import AcceptInviteIn, LoginIn, MeOut, RegisterIn, TokenOut
from app.services import audit, org_options, site_provision, site_templates
from app.services import lenders as lenders_service

router = APIRouter(prefix="/v1/auth", tags=["auth"])


def _slugify(name: str) -> str:
    base = "".join(c if c.isalnum() else "-" for c in name.lower()).strip("-")
    return "-".join(filter(None, base.split("-"))) or "org"


@router.post("/login", response_model=TokenOut)
def login(payload: LoginIn, request: Request, db: Session = Depends(get_db)) -> TokenOut:
    user = db.execute(select(User).where(User.email == payload.email)).scalar_one_or_none()
    if user is None or not user.password_hash or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="invalid credentials")
    audit.record(
        db, org_id=user.organization_id, actor=user, request=request,
        action="auth.login", entity_type="user", entity_id=user.id,
        summary=f"{user.email} signed in",
    )
    db.commit()
    return TokenOut(access_token=create_access_token(user.id, user.organization_id))


@router.get("/me", response_model=MeOut)
def me(user: User = Depends(get_current_user)) -> MeOut:
    return MeOut(
        id=user.id,
        email=user.email,
        name=user.name,
        role=user.role.value,
        organization_id=user.organization_id,
        is_platform_admin=user.is_platform_admin,
    )


@router.post("/accept-invite", response_model=TokenOut)
def accept_invite(payload: AcceptInviteIn, request: Request, db: Session = Depends(get_db)) -> TokenOut:
    """Set a password from an emailed invite link, then sign in."""
    user_id = decode_invite_token(payload.token)
    user = db.get(User, user_id) if user_id else None
    if user is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="invalid or expired invite")
    user.password_hash = hash_password(payload.password)
    audit.record(
        db, org_id=user.organization_id, actor=user, request=request,
        action="auth.invite_accepted", entity_type="user", entity_id=user.id,
        summary=f"{user.email} set a password from an invite",
    )
    db.commit()
    return TokenOut(access_token=create_access_token(user.id, user.organization_id))


@router.post("/register", response_model=TokenOut, status_code=201)
def register(payload: RegisterIn, db: Session = Depends(get_db)) -> TokenOut:
    """Create a new organization and its owner. (Broker/team self-signup.)"""
    existing = db.execute(select(User).where(User.email == payload.email)).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="email already registered")

    slug = _slugify(payload.organization_name)
    if db.execute(select(Organization).where(Organization.slug == slug)).scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="organization name taken")

    org = Organization(name=payload.organization_name, slug=slug)
    db.add(org)
    db.flush()
    # Start the brokerage with a full, modern multi-page site (home + about +
    # services + contact), all customizable in the builder.
    site_provision.ensure_pages(db, org.id, None, site_templates.brokerage_pages(org.name))
    lenders_service.ensure_defaults(db, org.id)
    org_options.ensure_defaults(db, org.id)
    user = User(
        email=payload.email,
        name=payload.name,
        password_hash=hash_password(payload.password),
        role=Role.OWNER,
        organization_id=org.id,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return TokenOut(access_token=create_access_token(user.id, user.organization_id))
