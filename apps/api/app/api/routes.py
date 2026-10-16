from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_org
from app.db.base import get_db
from app.models import Contact, Deal, DealStage, Lead, LeadStatus, Organization, Task, User
from app.schemas import (
    DashboardStats,
    DealCreate,
    DealOut,
    DealStageUpdate,
    LeadCreate,
    LeadOut,
    TenantOut,
)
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


def _deal_out(deal: Deal, contact: Contact) -> DealOut:
    name = " ".join(filter(None, [contact.first_name, contact.last_name]))
    return DealOut(
        id=deal.id,
        stage=deal.stage.value,
        loan_amount=float(deal.loan_amount) if deal.loan_amount is not None else None,
        product=deal.product,
        lender=deal.lender,
        contact_id=deal.contact_id,
        contact_name=name,
    )


@router.get("/orgs/{org_id}/deals", response_model=list[DealOut])
def list_deals(
    org_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[DealOut]:
    require_org(user, org_id)
    rows = db.execute(
        select(Deal, Contact)
        .join(Contact, Deal.contact_id == Contact.id)
        .where(Deal.organization_id == org_id)
        .order_by(Deal.created_at)
    ).all()
    return [_deal_out(deal, contact) for deal, contact in rows]


@router.patch("/orgs/{org_id}/deals/{deal_id}", response_model=DealOut)
def update_deal_stage(
    org_id: str,
    deal_id: str,
    payload: DealStageUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> DealOut:
    require_org(user, org_id)
    try:
        stage = DealStage(payload.stage)
    except ValueError as err:
        raise HTTPException(status_code=422, detail="invalid stage") from err

    deal = db.get(Deal, deal_id)
    if deal is None or deal.organization_id != org_id:
        raise HTTPException(status_code=404, detail="deal not found")
    deal.stage = stage
    db.commit()
    contact = db.get(Contact, deal.contact_id)
    return _deal_out(deal, contact)


@router.post("/orgs/{org_id}/deals", response_model=DealOut, status_code=201)
def create_deal(
    org_id: str,
    payload: DealCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> DealOut:
    require_org(user, org_id)
    contact = db.get(Contact, payload.contact_id)
    if contact is None or contact.organization_id != org_id:
        raise HTTPException(status_code=404, detail="contact not found")
    try:
        stage = DealStage(payload.stage)
    except ValueError as err:
        raise HTTPException(status_code=422, detail="invalid stage") from err

    deal = Deal(
        organization_id=org_id,
        contact_id=payload.contact_id,
        stage=stage,
        product=payload.product,
        loan_amount=payload.loan_amount,
    )
    db.add(deal)
    db.commit()
    db.refresh(deal)
    return _deal_out(deal, contact)


@router.post("/qualify")
def qualify_estimate(data: QualificationInput) -> dict:
    """Deterministic pre-qualification ESTIMATE (Phase 5). Not a lender approval."""
    return qualify(data).__dict__
