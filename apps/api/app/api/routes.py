from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_org
from app.db.base import get_db
from app.models import Contact, Deal, DealStage, Lead, LeadStatus, Organization, Task, User
from app.schemas import DashboardStats, LeadCreate, LeadOut, TenantOut
from app.services.qualification import QualificationInput, qualify

router = APIRouter(prefix="/v1")


@router.get("/tenants/by-key/{key}", response_model=TenantOut | None)
def get_tenant_by_key(key: str, db: Session = Depends(get_db)) -> Organization | None:
    """Resolve a tenant by subdomain slug or custom domain (used by the web proxy)."""
    stmt = select(Organization).where(
        or_(Organization.slug == key, Organization.custom_domain == key)
    )
    return db.execute(stmt).scalar_one_or_none()


@router.get("/orgs/{org_id}/dashboard", response_model=DashboardStats)
def dashboard(
    org_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> DashboardStats:
    require_org(user, org_id)

    def count(stmt) -> int:
        return db.execute(stmt).scalar_one()

    return DashboardStats(
        leads=count(
            select(func.count())
            .select_from(Lead)
            .where(Lead.organization_id == org_id, Lead.status == LeadStatus.NEW)
        ),
        contacts=count(
            select(func.count()).select_from(Contact).where(Contact.organization_id == org_id)
        ),
        open_deals=count(
            select(func.count())
            .select_from(Deal)
            .where(
                Deal.organization_id == org_id,
                Deal.stage.notin_([DealStage.FUNDED, DealStage.LOST]),
            )
        ),
        open_tasks=count(
            select(func.count())
            .select_from(Task)
            .where(Task.organization_id == org_id, Task.done.is_(False))
        ),
    )


@router.post("/orgs/{org_id}/leads", response_model=LeadOut, status_code=201)
def create_lead(org_id: str, payload: LeadCreate, db: Session = Depends(get_db)) -> Lead:
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="organization not found")

    lead = Lead(
        organization_id=org_id,
        name=payload.name,
        email=payload.email,
        phone=payload.phone,
        message=payload.message,
        source=payload.source,
    )
    db.add(lead)
    db.commit()
    db.refresh(lead)
    # Phase 2: notify_new_lead.delay(lead.id)
    return lead


@router.post("/qualify")
def qualify_estimate(data: QualificationInput) -> dict:
    """Deterministic pre-qualification ESTIMATE (Phase 5). Not a lender approval."""
    return qualify(data).__dict__
