"""Platform operator (MortgagePine staff) endpoints — a cross-tenant plane.

These are deliberately separate from the per-brokerage `/v1/orgs/...` API: they
are gated by `require_platform` (the `is_platform_admin` flag), never by a
brokerage role, and every tenant access (impersonation) is written to that
tenant's audit log. A brokerage OWNER can never reach these routes.
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import require_platform
from app.core.config import settings
from app.core.security import create_access_token, create_invite_token
from app.db.base import get_db
from app.models import Contact, Deal, Lead, Organization, Role, User
from app.schemas import (
    ImpersonateOut,
    PlatformOrgCreate,
    PlatformOrgCreated,
    PlatformOrgRow,
)
from app.services import audit, org_options, site_provision, site_templates
from app.services import email as email_service
from app.services import lenders as lenders_service

router = APIRouter(prefix="/v1/platform", tags=["platform"])


def _slugify(name: str) -> str:
    base = "".join(c if c.isalnum() else "-" for c in name.lower()).strip("-")
    return "-".join(filter(None, base.split("-"))) or "org"


def _counts(db: Session, model) -> dict[str, int]:
    rows = db.execute(
        select(model.organization_id, func.count()).group_by(model.organization_id)
    ).all()
    return {org_id: n for org_id, n in rows}


@router.get("/orgs", response_model=list[PlatformOrgRow])
def list_orgs(
    db: Session = Depends(get_db),
    _: User = Depends(require_platform),
) -> list[PlatformOrgRow]:
    """Every brokerage on the platform, with headline counts."""
    orgs = db.execute(select(Organization).order_by(Organization.created_at)).scalars().all()
    users = _counts(db, User)
    leads = _counts(db, Lead)
    contacts = _counts(db, Contact)
    deals = _counts(db, Deal)
    return [
        PlatformOrgRow(
            id=o.id, name=o.name, slug=o.slug, province=o.province,
            users=users.get(o.id, 0), leads=leads.get(o.id, 0),
            contacts=contacts.get(o.id, 0), deals=deals.get(o.id, 0),
            created_at=o.created_at,
        )
        for o in orgs
    ]


@router.post("/orgs", response_model=PlatformOrgCreated, status_code=201)
def create_org(
    payload: PlatformOrgCreate,
    request: Request,
    db: Session = Depends(get_db),
    operator: User = Depends(require_platform),
) -> PlatformOrgCreated:
    """Provision a new brokerage, optionally inviting its first owner."""
    slug = _slugify(payload.name)
    if db.execute(select(Organization).where(Organization.slug == slug)).scalar_one_or_none():
        raise HTTPException(status_code=409, detail="a brokerage with a similar name exists")
    org = Organization(name=payload.name, slug=slug)
    db.add(org)
    db.flush()
    # Full, modern multi-page starter site (home + about + services + contact).
    site_provision.ensure_pages(db, org.id, None, site_templates.brokerage_pages(org.name))
    lenders_service.ensure_defaults(db, org.id)
    org_options.ensure_defaults(db, org.id)

    invite_link: str | None = None
    if payload.owner_email:
        email = payload.owner_email.strip().lower()
        if db.execute(select(User).where(User.email == email)).scalar_one_or_none():
            raise HTTPException(status_code=409, detail="that owner email is already in use")
        owner = User(
            organization_id=org.id, email=email, name=payload.owner_name,
            password_hash=None, role=Role.OWNER,
        )
        db.add(owner)
        db.flush()
        token = create_invite_token(owner.id)
        invite_link = f"{settings.web_base_url}/app/accept-invite?token={token}"
        if not settings.resend_api_key:  # dev: surface the link
            logging.getLogger("mortgagepine.email").info(
                "[platform] owner invite for %s: %s", email, invite_link
            )
        email_service.send_email(
            email,
            f"You've been set up on MortgagePine for {org.name}",
            f"<p>Your brokerage <strong>{org.name}</strong> is ready. "
            f'Set your password to get started:</p><p><a href="{invite_link}">'
            "Set your password</a></p><p>This link expires in 7 days.</p>",
        )

    # Audit in the NEW org, attributing the action to the platform operator.
    audit.record(
        db, org_id=org.id, actor=operator, request=request,
        action="platform.org_created", entity_type="organization", entity_id=org.id,
        summary=f"Platform operator {operator.email} created brokerage {org.name}",
    )
    db.commit()
    return PlatformOrgCreated(
        id=org.id, name=org.name, slug=org.slug, owner_invite_link=invite_link
    )


@router.post("/orgs/{org_id}/impersonate", response_model=ImpersonateOut)
def impersonate(
    org_id: str,
    request: Request,
    db: Session = Depends(get_db),
    operator: User = Depends(require_platform),
) -> ImpersonateOut:
    """Mint a scoped session into a brokerage (as one of its owners/admins) for
    support. The access is recorded in that brokerage's audit log."""
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="brokerage not found")
    # Prefer an OWNER, then any ADMIN, so impersonation lands on a real admin seat.
    def _first(role: Role) -> User | None:
        return db.execute(
            select(User).where(
                User.organization_id == org_id, User.role == role,
                User.password_hash.is_not(None),
            )
        ).scalars().first()

    target = _first(Role.OWNER) or _first(Role.ADMIN)
    if target is None:
        raise HTTPException(status_code=409, detail="this brokerage has no active admin to enter as")

    audit.record(
        db, org_id=org_id, actor=operator, request=request,
        action="platform.impersonate", entity_type="user", entity_id=target.id,
        summary=f"Platform operator {operator.email} entered {org.name} as {target.email}",
    )
    db.commit()
    return ImpersonateOut(
        access_token=create_access_token(target.id, org_id),
        organization_id=org_id,
        organization_name=org.name,
        acting_as_email=target.email,
    )
