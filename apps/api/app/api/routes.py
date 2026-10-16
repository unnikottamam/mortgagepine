from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_org
from app.db.base import get_db
from app.models import (
    Activity,
    ActivityType,
    Contact,
    Deal,
    DealStage,
    Lead,
    LeadStatus,
    Organization,
    Task,
    User,
)
from app.schemas import (
    ActivityCreate,
    ActivityOut,
    ContactDetail,
    ContactRow,
    ContactUpdate,
    DashboardStats,
    DealCreate,
    DealOut,
    DealStageUpdate,
    LeadConvertOut,
    LeadCreate,
    LeadOut,
    LeadRow,
    LeadStatusUpdate,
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


@router.get("/orgs/{org_id}/leads", response_model=list[LeadRow])
def list_leads(
    org_id: str,
    status: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[Lead]:
    require_org(user, org_id)
    stmt = select(Lead).where(Lead.organization_id == org_id)
    if status:
        try:
            stmt = stmt.where(Lead.status == LeadStatus(status))
        except ValueError as err:
            raise HTTPException(status_code=422, detail="invalid status") from err
    stmt = stmt.order_by(Lead.created_at.desc())
    return list(db.execute(stmt).scalars().all())


@router.patch("/orgs/{org_id}/leads/{lead_id}", response_model=LeadRow)
def update_lead_status(
    org_id: str,
    lead_id: str,
    payload: LeadStatusUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Lead:
    require_org(user, org_id)
    try:
        new_status = LeadStatus(payload.status)
    except ValueError as err:
        raise HTTPException(status_code=422, detail="invalid status") from err

    lead = db.get(Lead, lead_id)
    if lead is None or lead.organization_id != org_id:
        raise HTTPException(status_code=404, detail="lead not found")
    lead.status = new_status
    db.commit()
    db.refresh(lead)
    return lead


@router.post("/orgs/{org_id}/leads/{lead_id}/convert", response_model=LeadConvertOut)
def convert_lead(
    org_id: str,
    lead_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> LeadConvertOut:
    """Turn a lead into a Contact, link them, and mark the lead CONVERTED."""
    require_org(user, org_id)
    lead = db.get(Lead, lead_id)
    if lead is None or lead.organization_id != org_id:
        raise HTTPException(status_code=404, detail="lead not found")
    if lead.contact_id is not None:
        return LeadConvertOut(contact_id=lead.contact_id)

    first, _, last = (lead.name or "Unknown").partition(" ")
    contact = Contact(
        first_name=first or "Unknown",
        last_name=last or None,
        email=lead.email,
        phone=lead.phone,
        organization_id=org_id,
        owner_id=user.id,
    )
    db.add(contact)
    db.flush()
    lead.contact_id = contact.id
    lead.status = LeadStatus.CONVERTED
    db.commit()
    return LeadConvertOut(contact_id=contact.id)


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


@router.get("/orgs/{org_id}/contacts", response_model=list[ContactRow])
def list_contacts(
    org_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[Contact]:
    require_org(user, org_id)
    stmt = (
        select(Contact)
        .where(Contact.organization_id == org_id)
        .order_by(Contact.created_at.desc())
    )
    return list(db.execute(stmt).scalars().all())


@router.get("/orgs/{org_id}/contacts/{contact_id}", response_model=ContactDetail)
def get_contact(
    org_id: str,
    contact_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ContactDetail:
    require_org(user, org_id)
    contact = db.get(Contact, contact_id)
    if contact is None or contact.organization_id != org_id:
        raise HTTPException(status_code=404, detail="contact not found")

    deals = db.execute(
        select(Deal).where(Deal.contact_id == contact_id).order_by(Deal.created_at)
    ).scalars().all()
    activities = db.execute(
        select(Activity)
        .where(Activity.contact_id == contact_id)
        .order_by(Activity.created_at.desc())
    ).scalars().all()

    return ContactDetail(
        id=contact.id,
        first_name=contact.first_name,
        last_name=contact.last_name,
        email=contact.email,
        phone=contact.phone,
        address=contact.address,
        created_at=contact.created_at,
        deals=[_deal_out(d, contact) for d in deals],
        activities=[ActivityOut.model_validate(a) for a in activities],
    )


@router.patch("/orgs/{org_id}/contacts/{contact_id}", response_model=ContactRow)
def update_contact(
    org_id: str,
    contact_id: str,
    payload: ContactUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Contact:
    require_org(user, org_id)
    contact = db.get(Contact, contact_id)
    if contact is None or contact.organization_id != org_id:
        raise HTTPException(status_code=404, detail="contact not found")
    contact.first_name = payload.first_name
    contact.last_name = payload.last_name
    contact.email = payload.email
    contact.phone = payload.phone
    contact.address = payload.address
    db.commit()
    db.refresh(contact)
    return contact


@router.post(
    "/orgs/{org_id}/contacts/{contact_id}/activities",
    response_model=ActivityOut,
    status_code=201,
)
def add_activity(
    org_id: str,
    contact_id: str,
    payload: ActivityCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Activity:
    require_org(user, org_id)
    contact = db.get(Contact, contact_id)
    if contact is None or contact.organization_id != org_id:
        raise HTTPException(status_code=404, detail="contact not found")
    try:
        activity_type = ActivityType(payload.type)
    except ValueError as err:
        raise HTTPException(status_code=422, detail="invalid activity type") from err
    if not payload.body.strip():
        raise HTTPException(status_code=422, detail="body is required")

    activity = Activity(
        organization_id=org_id,
        contact_id=contact_id,
        type=activity_type,
        body=payload.body.strip(),
    )
    db.add(activity)
    db.commit()
    db.refresh(activity)
    return activity


@router.post("/qualify")
def qualify_estimate(data: QualificationInput) -> dict:
    """Deterministic pre-qualification ESTIMATE (Phase 5). Not a lender approval."""
    return qualify(data).__dict__
