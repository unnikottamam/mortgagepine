from __future__ import annotations

import base64
import csv
import dataclasses
import html as html_lib
import io
import logging
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import RedirectResponse, Response
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import (
    agent_sees_all,
    get_current_user,
    is_admin,
    require_admin,
    require_org,
)
from app.core.config import settings
from app.core.security import create_invite_token
from app.db.base import get_db
from app.models import (
    Activity,
    ActivityType,
    ApplicantRole,
    AuditLog,
    AvailabilityBlock,
    BlogPost,
    ChecklistItem,
    Contact,
    Deal,
    DealApplicant,
    DealStage,
    Document,
    DocumentStatus,
    DocumentType,
    EmailTemplate,
    Lead,
    LeadApplicant,
    LeadStatus,
    Lender,
    Meeting,
    MeetingAttendee,
    Organization,
    OrgOption,
    Role,
    RsvpStatus,
    Sequence,
    SequenceEnrollment,
    SequenceStep,
    SequenceTrigger,
    SiteAsset,
    SiteBlock,
    SitePage,
    Task,
    User,
)
from app.schemas import (
    ActivityCreate,
    ActivityFeedRow,
    ActivityOut,
    AgentProfileOut,
    AgentProfileUpdate,
    AgentSiteCard,
    AgentSiteOut,
    ApplicantAdd,
    ApplicantOut,
    ApplicantUpdate,
    AuditLogRow,
    AuditPage,
    AvailabilityBlockCreate,
    AvailabilityBlockOut,
    BlogPostCreate,
    BlogPostOut,
    BlogPostRow,
    BlogPostUpdate,
    BookingOut,
    BookingRequest,
    BookingSlots,
    CalendarFeed,
    ChecklistItemCreate,
    ChecklistItemOut,
    ClosingCostsIn,
    ContactCreate,
    ContactDetail,
    ContactIncomeOut,
    ContactRow,
    ContactUpdate,
    DashboardStats,
    DealCreate,
    DealIncomeOut,
    DealIncomeRow,
    DealOut,
    DealStageUpdate,
    DealUpdate,
    DocumentConfirm,
    DocumentOut,
    EmailPreviewIn,
    EmailSend,
    EnrollmentOut,
    EnrollRequest,
    GstRebateIn,
    HostResolveOut,
    LandTransferIn,
    LeadApplicantInfo,
    LeadAssign,
    LeadConvertOut,
    LeadCreate,
    LeadOut,
    LeadRow,
    LeadStatusUpdate,
    LenderCreate,
    LenderOut,
    MeetingCreate,
    MeetingOut,
    MeetingRow,
    MeetingUpdate,
    OrgOptionCreate,
    OrgOptionOut,
    OrgSettings,
    OrgSettingsUpdate,
    PortalLink,
    ReportMonthRow,
    ReportSourceRow,
    ReportsOut,
    ReportStageRow,
    RsvpOut,
    SequenceDetail,
    SequenceOut,
    SequenceSave,
    SequenceStepOut,
    SiteAssetOut,
    SiteBlockCreate,
    SiteBlockOut,
    SiteBlockReorder,
    SiteBlockUpdate,
    SiteContent,
    SiteContentUpdate,
    SitePageCreate,
    SitePageOut,
    SitePageRow,
    SitePageSave,
    TaskCreate,
    TaskRow,
    TaskUpdate,
    TemplateCreate,
    TemplateOut,
    TenantOut,
    UserCreate,
    UserInviteOut,
    UserOut,
    WebhookInfo,
    normalize_phone_ca,
)
from app.services import (
    audit,
    calculators,
    checklist,
    email_render,
    events,
    ics,
    images,
    org_options,
    qualification,
    routing,
    scheduling,
    segments,
    site_provision,
    site_templates,
    storage,
    templating,
)
from app.services import email as email_service
from app.services import (
    lenders as lenders_service,
)
from app.services import sequences as sequences_service
from app.services.income import annual_income_from_documents
from app.services.qualification import QualificationInput, qualify
from app.workers.tasks import extract_document, notify_new_lead

router = APIRouter(prefix="/v1")


@router.get("/tenants/by-key/{key}", response_model=TenantOut | None)
def get_tenant_by_key(key: str, db: Session = Depends(get_db)) -> Organization | None:
    """Resolve a tenant by subdomain slug or custom domain (used by the web proxy)."""
    stmt = select(Organization).where(
        or_(Organization.slug == key, Organization.custom_domain == key)
    )
    return db.execute(stmt).scalar_one_or_none()


@router.get("/tenants/resolve/{key}", response_model=HostResolveOut | None)
def resolve_host(key: str, db: Session = Depends(get_db)) -> HostResolveOut | None:
    """PUBLIC: map a hostname to a brokerage site, or an agent's own-domain site.

    Used by the web tenant surface so an agent custom domain serves that agent's
    site at the root instead of the brokerage's.
    """
    key = key.lower()
    org = db.execute(
        select(Organization).where(or_(Organization.slug == key, Organization.custom_domain == key))
    ).scalar_one_or_none()
    if org is not None:
        return HostResolveOut(org_key=org.slug, agent_slug=None)
    user = db.execute(select(User).where(User.custom_domain == key)).scalar_one_or_none()
    if user is not None and user.site_slug:
        org2 = db.get(Organization, user.organization_id)
        if org2 is not None:
            return HostResolveOut(org_key=org2.slug, agent_slug=user.site_slug)
    return None


@router.get("/tenants/by-key/{key}/site-blocks", response_model=list[SiteBlockOut])
def get_tenant_site_blocks(key: str, db: Session = Depends(get_db)) -> list[SiteBlock]:
    """PUBLIC: visible content blocks for a broker's site, in display order."""
    org = db.execute(
        select(Organization).where(
            or_(Organization.slug == key, Organization.custom_domain == key)
        )
    ).scalar_one_or_none()
    if org is None:
        return []
    return list(
        db.execute(
            select(SiteBlock)
            .where(
                SiteBlock.organization_id == org.id,
                SiteBlock.user_id.is_(None),  # brokerage-site blocks only
                SiteBlock.visible.is_(True),
            )
            .order_by(SiteBlock.position, SiteBlock.created_at)
        ).scalars().all()
    )


def _blog_slug(db: Session, org_id: str, title: str) -> str:
    base = "-".join("".join(c if c.isalnum() else " " for c in title.lower()).split()) or "post"
    slug = base
    n = 2
    while db.execute(
        select(BlogPost).where(BlogPost.organization_id == org_id, BlogPost.slug == slug)
    ).scalar_one_or_none() is not None:
        slug = f"{base}-{n}"
        n += 1
    return slug


@router.get("/tenants/by-key/{key}/blog", response_model=list[BlogPostRow])
def get_tenant_blog(key: str, db: Session = Depends(get_db)) -> list[BlogPost]:
    """PUBLIC: a broker's published blog posts, newest first."""
    org = db.execute(
        select(Organization).where(
            or_(Organization.slug == key, Organization.custom_domain == key)
        )
    ).scalar_one_or_none()
    if org is None:
        return []
    return list(
        db.execute(
            select(BlogPost)
            .where(BlogPost.organization_id == org.id, BlogPost.published.is_(True))
            .order_by(BlogPost.published_at.desc().nulls_last(), BlogPost.created_at.desc())
        ).scalars().all()
    )


@router.get("/tenants/by-key/{key}/blog/{slug}", response_model=BlogPostOut | None)
def get_tenant_blog_post(key: str, slug: str, db: Session = Depends(get_db)) -> BlogPost | None:
    """PUBLIC: a single published blog post by slug."""
    org = db.execute(
        select(Organization).where(
            or_(Organization.slug == key, Organization.custom_domain == key)
        )
    ).scalar_one_or_none()
    if org is None:
        return None
    return db.execute(
        select(BlogPost).where(
            BlogPost.organization_id == org.id,
            BlogPost.slug == slug,
            BlogPost.published.is_(True),
        )
    ).scalar_one_or_none()


@router.get("/orgs/{org_id}/dashboard", response_model=DashboardStats)
def dashboard(
    org_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> DashboardStats:
    require_org(user, org_id)
    # Counts respect visibility: in 'own' mode an agent sees only their own book,
    # so the dashboard matches what the leads/contacts/deals/tasks lists show.
    sees_all = agent_sees_all(user, db.get(Organization, org_id))

    def count(stmt) -> int:
        return db.execute(stmt).scalar_one()

    new_leads = (
        select(func.count())
        .select_from(Lead)
        .where(Lead.organization_id == org_id, Lead.status == LeadStatus.NEW)
    )
    if not is_admin(user):  # leads are always own-only for agents (matches list_leads)
        new_leads = new_leads.where(Lead.assignee_id == user.id)

    contacts = select(func.count()).select_from(Contact).where(Contact.organization_id == org_id)
    open_deals = (
        select(func.count())
        .select_from(Deal)
        .where(
            Deal.organization_id == org_id,
            Deal.stage.notin_([DealStage.FUNDED, DealStage.LOST]),
        )
    )
    open_tasks = (
        select(func.count())
        .select_from(Task)
        .where(Task.organization_id == org_id, Task.done.is_(False))
    )
    if not sees_all:
        contacts = contacts.where(Contact.owner_id == user.id)
        open_deals = open_deals.where(Deal.owner_id == user.id)
        open_tasks = open_tasks.where(Task.assignee_id == user.id)

    return DashboardStats(
        leads=count(new_leads),
        contacts=count(contacts),
        open_deals=count(open_deals),
        open_tasks=count(open_tasks),
    )


@router.get("/orgs/{org_id}/activities", response_model=list[ActivityFeedRow])
def recent_activities(
    org_id: str,
    limit: int = 8,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[ActivityFeedRow]:
    """Most recent activities across the org (for the dashboard feed)."""
    require_org(user, org_id)
    limit = max(1, min(limit, 50))
    stmt = (
        select(Activity, Contact)
        .join(Contact, Activity.contact_id == Contact.id)
        .where(Activity.organization_id == org_id)
    )
    if not agent_sees_all(user, db.get(Organization, org_id)):
        stmt = stmt.where(Contact.owner_id == user.id)
    rows = db.execute(stmt.order_by(Activity.created_at.desc()).limit(limit)).all()
    return [
        ActivityFeedRow(
            id=a.id,
            type=a.type.value,
            body=a.body,
            created_at=a.created_at,
            contact_id=a.contact_id,
            contact_name=" ".join(filter(None, [c.first_name, c.last_name])),
        )
        for a, c in rows
    ]


@router.get("/orgs/{org_id}/reports", response_model=ReportsOut)
def reports(
    org_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ReportsOut:
    """Phase 4 analytics: pipeline value by stage, lead→deal conversion by source,
    funded volume (incl. last 6 months), and commission — both the expected
    commission across the open pipeline and the earned commission on funded
    deals, using each deal's effective rate (override or org default).

    A deal's gross commission is a share of the loan amount (a labelled estimate
    of a finder's fee, not a payout — fees vary by lender/product)."""
    require_org(user, org_id)
    org_rate = _org_commission_rate(db, org_id)
    # In 'own' mode an agent's reports cover only their own deals/leads.
    sees_all = agent_sees_all(user, db.get(Organization, org_id))
    deal_scope = [] if sees_all else [Deal.owner_id == user.id]
    lead_scope = [] if is_admin(user) else [Lead.assignee_id == user.id]

    def amt(x) -> float:
        return float(x) if x is not None else 0.0

    def commission_sum(stages: list[DealStage]) -> float:
        """Sum loan_amount × effective rate over deals in the given stages."""
        rows = db.execute(
            select(Deal.loan_amount, Deal.commission_rate).where(
                Deal.organization_id == org_id,
                Deal.stage.in_(stages),
                Deal.loan_amount.isnot(None),
                *deal_scope,
            )
        ).all()
        total = Decimal(0)
        for loan, rate in rows:
            total += loan * (rate if rate is not None else org_rate)
        return round(float(total), 2)

    # Pipeline value by stage (active stages only — exclude LOST and FUNDED).
    active = [s for s in DealStage if s not in (DealStage.LOST, DealStage.FUNDED)]
    stage_rows = db.execute(
        select(Deal.stage, func.count(), func.coalesce(func.sum(Deal.loan_amount), 0))
        .where(Deal.organization_id == org_id, Deal.stage.in_(active), *deal_scope)
        .group_by(Deal.stage)
    ).all()
    by_stage = {s: (c, v) for s, c, v in stage_rows}
    pipeline = [
        ReportStageRow(stage=s.value, count=by_stage[s][0], value=amt(by_stage[s][1]))
        for s in active
        if s in by_stage
    ]
    open_pipeline_value = sum(r.value for r in pipeline)

    # Funded totals.
    funded_count, funded_sum = db.execute(
        select(func.count(), func.coalesce(func.sum(Deal.loan_amount), 0)).where(
            Deal.organization_id == org_id, Deal.stage == DealStage.FUNDED, *deal_scope
        )
    ).one()
    funded_volume = amt(funded_sum)

    # Funded volume by month (last 6 calendar months), by closing date else created.
    period = func.date_trunc("month", func.coalesce(Deal.closing_date, Deal.created_at))
    month_rows = db.execute(
        select(period.label("m"), func.count(), func.coalesce(func.sum(Deal.loan_amount), 0))
        .where(Deal.organization_id == org_id, Deal.stage == DealStage.FUNDED, *deal_scope)
        .group_by("m")
        .order_by(period.desc())
        .limit(6)
    ).all()
    funded_by_month = [
        ReportMonthRow(month=m.strftime("%Y-%m"), count=c, volume=amt(v))
        for m, c, v in reversed(month_rows)
    ]

    # Lead → conversion by source (group by the raw column; label null as "unknown").
    src_rows = db.execute(
        select(
            Lead.source,
            func.count(),
            func.count().filter(Lead.status == LeadStatus.CONVERTED),
        )
        .where(Lead.organization_id == org_id, *lead_scope)
        .group_by(Lead.source)
    ).all()
    sources = [
        ReportSourceRow(
            source=src or "unknown",
            leads=total,
            converted=conv,
            conversion_rate=(conv / total) if total else 0.0,
        )
        for src, total, conv in sorted(src_rows, key=lambda r: r[1], reverse=True)
    ]
    lead_count = sum(r.leads for r in sources)
    converted_count = sum(r.converted for r in sources)

    return ReportsOut(
        open_pipeline_value=open_pipeline_value,
        funded_count=funded_count,
        funded_volume=funded_volume,
        lead_count=lead_count,
        converted_count=converted_count,
        conversion_rate=(converted_count / lead_count) if lead_count else 0.0,
        commission_rate=float(org_rate),
        estimated_commission=commission_sum([DealStage.FUNDED]),
        pipeline_commission=commission_sum(active),
        pipeline=pipeline,
        sources=sources,
        funded_by_month=funded_by_month,
    )


@router.get("/orgs/{org_id}/audit", response_model=AuditPage)
def list_audit(
    org_id: str,
    action: str | None = None,
    actor_id: str | None = None,
    limit: int = 50,
    offset: int = 0,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AuditPage:
    """Compliance trail — admin/owner only. Filterable by action and actor."""
    require_admin(user, org_id)
    limit = min(max(limit, 1), 200)
    offset = max(offset, 0)

    base = select(AuditLog).where(AuditLog.organization_id == org_id)
    if action:
        base = base.where(AuditLog.action == action)
    if actor_id:
        base = base.where(AuditLog.actor_id == actor_id)

    total = db.execute(
        select(func.count()).select_from(base.subquery())
    ).scalar_one()
    rows = db.execute(
        base.order_by(AuditLog.created_at.desc()).limit(limit).offset(offset)
    ).scalars().all()
    # Distinct action types in this org (drives the filter dropdown).
    actions = db.execute(
        select(AuditLog.action)
        .where(AuditLog.organization_id == org_id)
        .distinct()
        .order_by(AuditLog.action)
    ).scalars().all()
    return AuditPage(
        items=[AuditLogRow.model_validate(r) for r in rows],
        total=total,
        actions=list(actions),
    )


@router.get("/orgs/{org_id}/audit.csv")
def export_audit_csv(
    org_id: str,
    action: str | None = None,
    actor_id: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    """Download the (filtered) audit trail as CSV — admin/owner only."""
    require_admin(user, org_id)
    stmt = select(AuditLog).where(AuditLog.organization_id == org_id)
    if action:
        stmt = stmt.where(AuditLog.action == action)
    if actor_id:
        stmt = stmt.where(AuditLog.actor_id == actor_id)
    stmt = stmt.order_by(AuditLog.created_at.desc()).limit(50000)  # safety cap
    rows = db.execute(stmt).scalars().all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["timestamp", "action", "actor_email", "entity_type", "entity_id", "ip", "summary"])
    for r in rows:
        writer.writerow([
            r.created_at.isoformat() if r.created_at else "",
            r.action,
            r.actor_email or "",
            r.entity_type or "",
            r.entity_id or "",
            r.ip or "",
            r.summary,
        ])
    stamp = datetime.now(UTC).strftime("%Y%m%d")
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="audit-{org_id}-{stamp}.csv"'},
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
        assignee_id=routing.pick_assignee(db, org_id),  # auto-route to an agent
    )
    db.add(lead)
    db.flush()
    for i, co in enumerate(payload.all_co_applicants(), start=1):
        db.add(
            LeadApplicant(
                organization_id=org_id, lead_id=lead.id, name=co.name,
                email=co.email, phone=co.phone, order=i,
            )
        )
    # Transactional outbox: emits with the lead (ids/source only — no PII); the
    # relay publishes it to Kafka. See docs/kafka.md.
    events.enqueue(db, "lead.created", org_id, {"lead_id": lead.id, "source": lead.source})
    db.commit()
    db.refresh(lead)
    try:
        notify_new_lead.delay(lead.id)
    except Exception:  # noqa: BLE001, S110 - never fail lead capture on a broker hiccup
        pass
    return lead


def _lead_co_applicants(db: Session, lead: Lead) -> list[LeadApplicantInfo]:
    """Additional applicants on a lead (name + details): the LeadApplicant rows,
    else the legacy single co_* fields."""
    rows = db.execute(
        select(LeadApplicant)
        .where(LeadApplicant.lead_id == lead.id)
        .order_by(LeadApplicant.order, LeadApplicant.created_at)
    ).scalars().all()
    if rows:
        return [LeadApplicantInfo(name=r.name, email=r.email, phone=r.phone) for r in rows]
    if lead.co_name:
        return [LeadApplicantInfo(name=lead.co_name, email=lead.co_email, phone=lead.co_phone)]
    return []


def _assert_can_touch_lead(user: User, lead: Lead) -> None:
    """Agents may only act on their own (or still-unowned) leads; admins on any."""
    if is_admin(user):
        return
    if lead.assignee_id not in (None, user.id):
        raise HTTPException(status_code=403, detail="not your lead")


def _ensure_owner(
    db: Session, lead: Lead, user: User, request: Request, org_id: str
) -> None:
    """A lead must have an owner before its status can progress. Default to the
    acting user, or the org's sole user if there's exactly one. Audited when set."""
    if lead.assignee_id is not None:
        return
    org_users = db.execute(
        select(User).where(User.organization_id == org_id)
    ).scalars().all()
    owner_id = org_users[0].id if len(org_users) == 1 else user.id
    lead.assignee_id = owner_id
    owner = db.get(User, owner_id)
    audit.record(
        db, org_id=org_id, actor=user, request=request,
        action="lead.assigned", entity_type="lead", entity_id=lead.id,
        summary=(
            f"Lead “{lead.name or lead.email or lead.id}” auto-assigned to "
            f"{(owner.name or owner.email) if owner else owner_id}"
        ),
    )


def _run_conversion(
    db: Session, lead: Lead, user: User, request: Request, org_id: str
) -> str | None:
    """Create the contact(s) + a grouped Deal from a lead. Idempotent: a lead
    that already has a contact is left alone. Returns the new deal id, if any.

    Shared by the explicit convert endpoint and the status→CONVERTED path."""
    if lead.contact_id is not None:
        return None

    first, _, last = (lead.name or "Unknown").partition(" ")
    contact = Contact(
        first_name=first or "Unknown",
        last_name=last or None,
        email=lead.email,
        phone=lead.phone,
        organization_id=org_id,
        owner_id=lead.assignee_id or user.id,  # carry the lead owner onto the contact
    )
    db.add(contact)
    db.flush()
    lead.contact_id = contact.id
    lead.status = LeadStatus.CONVERTED
    audit.record(
        db, org_id=org_id, actor=user, request=request,
        action="lead.converted", entity_type="contact", entity_id=contact.id,
        summary=f"Lead “{lead.name or lead.email or lead.id}” converted to a contact",
    )

    # Co-applicants on the lead → start ONE application grouping all borrowers.
    # Source of truth is the LeadApplicant rows; fall back to the legacy co_* fields.
    co_rows = db.execute(
        select(LeadApplicant)
        .where(LeadApplicant.lead_id == lead.id)
        .order_by(LeadApplicant.order, LeadApplicant.created_at)
    ).scalars().all()
    co_people = [(c.name, c.email, c.phone) for c in co_rows]
    if not co_people and lead.co_name:
        co_people = [(lead.co_name, lead.co_email, lead.co_phone)]

    deal_id: str | None = None
    if co_people:
        deal = Deal(
            organization_id=org_id, contact_id=contact.id, stage=DealStage.INQUIRY,
            owner_id=lead.assignee_id or user.id,
        )
        db.add(deal)
        db.flush()
        db.add(DealApplicant(
            organization_id=org_id, deal_id=deal.id, contact_id=contact.id,
            role=ApplicantRole.PRIMARY, order=0,
        ))
        for i, (co_name, co_email, co_phone) in enumerate(co_people, start=1):
            co_first, _, co_last = co_name.partition(" ")
            co_contact = Contact(
                first_name=co_first or co_name,
                last_name=co_last or None,
                email=co_email,
                phone=co_phone,
                organization_id=org_id,
                owner_id=lead.assignee_id or user.id,
            )
            db.add(co_contact)
            db.flush()
            db.add(DealApplicant(
                organization_id=org_id, deal_id=deal.id, contact_id=co_contact.id,
                role=ApplicantRole.CO_BORROWER, order=i,
            ))
        deal_id = deal.id
        names = ", ".join(p[0] for p in co_people)
        audit.record(
            db, org_id=org_id, actor=user, request=request,
            action="deal.created", entity_type="deal", entity_id=deal.id,
            summary=f"Application started from lead with co-applicant(s): {names}",
        )
    return deal_id


def _lead_row(db: Session, lead: Lead) -> LeadRow:
    assignee = db.get(User, lead.assignee_id) if lead.assignee_id else None
    return LeadRow(
        id=lead.id,
        name=lead.name,
        email=lead.email,
        phone=lead.phone,
        source=lead.source,
        message=lead.message,
        status=lead.status.value,
        contact_id=lead.contact_id,
        assignee_id=lead.assignee_id,
        assignee_name=(assignee.name or assignee.email) if assignee else None,
        co_applicants=_lead_co_applicants(db, lead),
        created_at=lead.created_at,
    )


@router.get("/orgs/{org_id}/leads", response_model=list[LeadRow])
def list_leads(
    org_id: str,
    status: str | None = None,
    unassigned: bool = False,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[LeadRow]:
    require_org(user, org_id)
    stmt = select(Lead).where(Lead.organization_id == org_id)
    # Visibility: super admins see everything (incl. unowned leads); agents see
    # only their own. Unowned leads are therefore surfaced to admins only.
    if not is_admin(user):
        stmt = stmt.where(Lead.assignee_id == user.id)
    elif unassigned:
        stmt = stmt.where(Lead.assignee_id.is_(None))
    if status:
        try:
            stmt = stmt.where(Lead.status == LeadStatus(status))
        except ValueError as err:
            raise HTTPException(status_code=422, detail="invalid status") from err
    stmt = stmt.order_by(Lead.created_at.desc())
    return [_lead_row(db, lead) for lead in db.execute(stmt).scalars().all()]


@router.patch("/orgs/{org_id}/leads/{lead_id}", response_model=LeadRow)
def update_lead_status(
    org_id: str,
    lead_id: str,
    payload: LeadStatusUpdate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> LeadRow:
    require_org(user, org_id)
    try:
        new_status = LeadStatus(payload.status)
    except ValueError as err:
        raise HTTPException(status_code=422, detail="invalid status") from err

    lead = db.get(Lead, lead_id)
    if lead is None or lead.organization_id != org_id:
        raise HTTPException(status_code=404, detail="lead not found")
    _assert_can_touch_lead(user, lead)

    # Progressing past NEW requires an owner — assign one first (assign-then-proceed).
    if new_status != LeadStatus.NEW:
        _ensure_owner(db, lead, user, request, org_id)

    old = lead.status.value
    lead.status = new_status
    audit.record(
        db, org_id=org_id, actor=user, request=request,
        action="lead.status_changed", entity_type="lead", entity_id=lead.id,
        summary=f"Lead “{lead.name or lead.email or lead.id}” {old} → {new_status.value}",
    )
    # CONVERTED auto-creates the contact(s) + grouped deal (idempotent). QUALIFIED
    # deliberately does NOT convert — it only requires an owner (least surprising).
    if new_status == LeadStatus.CONVERTED:
        _run_conversion(db, lead, user, request, org_id)
    db.commit()
    db.refresh(lead)
    return _lead_row(db, lead)


@router.patch("/orgs/{org_id}/leads/{lead_id}/assign", response_model=LeadRow)
def assign_lead(
    org_id: str,
    lead_id: str,
    payload: LeadAssign,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> LeadRow:
    require_org(user, org_id)
    lead = db.get(Lead, lead_id)
    if lead is None or lead.organization_id != org_id:
        raise HTTPException(status_code=404, detail="lead not found")
    _assert_can_touch_lead(user, lead)
    # Only admins reassign freely; an agent may only claim a lead for themselves.
    if not is_admin(user) and payload.assignee_id not in (None, user.id):
        raise HTTPException(status_code=403, detail="agents can only claim leads for themselves")
    agent = None
    if payload.assignee_id:
        agent = db.get(User, payload.assignee_id)
        if agent is None or agent.organization_id != org_id:
            raise HTTPException(status_code=422, detail="invalid assignee")
    lead.assignee_id = payload.assignee_id
    target = (agent.name or agent.email) if agent else "unassigned"
    audit.record(
        db, org_id=org_id, actor=user, request=request,
        action="lead.assigned", entity_type="lead", entity_id=lead.id,
        summary=f"Lead “{lead.name or lead.email or lead.id}” assigned to {target}",
    )
    db.commit()
    db.refresh(lead)
    return _lead_row(db, lead)


@router.get("/orgs/{org_id}/users", response_model=list[UserOut])
def list_users(
    org_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[User]:
    require_org(user, org_id)
    return list(
        db.execute(
            select(User).where(User.organization_id == org_id).order_by(User.name)
        ).scalars().all()
    )


@router.post("/orgs/{org_id}/users", response_model=UserInviteOut, status_code=201)
def create_user(
    org_id: str,
    payload: UserCreate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> UserInviteOut:
    """Add a teammate (agent/admin) to the brokerage and email them a link to set
    their password. Admin/owner only."""
    require_admin(user, org_id)
    existing = db.execute(
        select(User).where(User.email == payload.email)
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(status_code=409, detail="that email is already in use")
    new_user = User(
        organization_id=org_id,
        email=payload.email,
        name=payload.name,
        password_hash=None,  # set by the invitee via the emailed link
        role=Role(payload.role),
        nmls_id=payload.nmls_id,
    )
    db.add(new_user)
    db.flush()
    org = db.get(Organization, org_id)
    token = create_invite_token(new_user.id)
    link = f"{settings.web_base_url}/app/accept-invite?token={token}"
    brand = (org.name if org else "your brokerage")
    if not settings.resend_api_key:  # dev: surface the invite link (not PII)
        logging.getLogger("mortgagepine.email").info(
            "[invite] %s set-password link: %s", new_user.email, link
        )
    email_service.send_email(
        new_user.email,
        f"You've been invited to {brand} on MortgagePine",
        f"<p>Hi {html_lib.escape(payload.name)},</p>"
        f"<p>{html_lib.escape(user.name or user.email)} added you to "
        f"<strong>{html_lib.escape(brand)}</strong>. Set your password to get started:</p>"
        f'<p><a href="{link}">Set your password</a></p>'
        "<p>This link expires in 7 days.</p>",
    )
    audit.record(
        db, org_id=org_id, actor=user, request=request,
        action="user.invited", entity_type="user", entity_id=new_user.id,
        summary=f"Invited {payload.role.lower()} {payload.email} to the brokerage",
    )
    db.commit()
    db.refresh(new_user)
    return UserInviteOut(
        id=new_user.id, name=new_user.name, email=new_user.email,
        role=new_user.role.value, nmls_id=new_user.nmls_id, invite_link=link,
    )


@router.post("/orgs/{org_id}/leads/{lead_id}/convert", response_model=LeadConvertOut)
def convert_lead(
    org_id: str,
    lead_id: str,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> LeadConvertOut:
    """Turn a lead into a Contact + grouped Deal, link them, mark it CONVERTED."""
    require_org(user, org_id)
    lead = db.get(Lead, lead_id)
    if lead is None or lead.organization_id != org_id:
        raise HTTPException(status_code=404, detail="lead not found")
    _assert_can_touch_lead(user, lead)
    if lead.contact_id is not None:
        return LeadConvertOut(contact_id=lead.contact_id)
    _ensure_owner(db, lead, user, request, org_id)
    deal_id = _run_conversion(db, lead, user, request, org_id)
    db.commit()
    return LeadConvertOut(contact_id=lead.contact_id, deal_id=deal_id)


def _org_commission_rate(db: Session, org_id: str) -> Decimal:
    org = db.get(Organization, org_id)
    return org.commission_rate if org is not None else Decimal("0.01")


def _effective_commission_rate(deal: Deal, org_rate: Decimal) -> Decimal:
    """A deal's commission rate: its own override, else the org default."""
    return deal.commission_rate if deal.commission_rate is not None else org_rate


def _deal_out(
    deal: Deal,
    contact: Contact,
    org_rate: Decimal,
    applicant_names: list[str] | None = None,
) -> DealOut:
    name = " ".join(filter(None, [contact.first_name, contact.last_name]))
    loan = float(deal.loan_amount) if deal.loan_amount is not None else None
    rate = _effective_commission_rate(deal, org_rate)
    return DealOut(
        id=deal.id,
        stage=deal.stage.value,
        loan_amount=loan,
        interest_rate=float(deal.interest_rate) if deal.interest_rate is not None else None,
        product=deal.product,
        segment=deal.segment,
        segment_label=segments.label(deal.segment),
        lender=deal.lender,
        closing_date=deal.closing_date,
        renewal_date=deal.renewal_date,
        commission_rate=float(rate),
        commission_rate_override=(
            float(deal.commission_rate) if deal.commission_rate is not None else None
        ),
        expected_commission=round(loan * float(rate), 2) if loan is not None else None,
        contact_id=deal.contact_id,
        contact_name=name,
        applicant_names=applicant_names if applicant_names else [name],
    )


@router.get("/orgs/{org_id}/deals", response_model=list[DealOut])
def list_deals(
    org_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[DealOut]:
    require_org(user, org_id)
    deals_stmt = (
        select(Deal, Contact)
        .join(Contact, Deal.contact_id == Contact.id)
        .where(Deal.organization_id == org_id)
    )
    # Agents see only their own deals unless the brokerage opens visibility.
    if not agent_sees_all(user, db.get(Organization, org_id)):
        deals_stmt = deals_stmt.where(Deal.owner_id == user.id)
    rows = db.execute(deals_stmt.order_by(Deal.created_at)).all()
    # All applicants per deal (primary first), in one query.
    app_rows = db.execute(
        select(DealApplicant, Contact)
        .join(Contact, DealApplicant.contact_id == Contact.id)
        .where(DealApplicant.organization_id == org_id)
        .order_by(DealApplicant.order, DealApplicant.created_at)
    ).all()
    by_deal: dict[str, list[str]] = {}
    for a, c in app_rows:
        by_deal.setdefault(a.deal_id, []).append(
            " ".join(filter(None, [c.first_name, c.last_name]))
        )
    org_rate = _org_commission_rate(db, org_id)
    return [_deal_out(deal, contact, org_rate, by_deal.get(deal.id)) for deal, contact in rows]


@router.patch("/orgs/{org_id}/deals/{deal_id}", response_model=DealOut)
def update_deal_stage(
    org_id: str,
    deal_id: str,
    payload: DealStageUpdate,
    request: Request,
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
    changed = deal.stage != stage
    old = deal.stage.value
    deal.stage = stage
    if changed:
        audit.record(
            db, org_id=org_id, actor=user, request=request,
            action="deal.stage_changed", entity_type="deal", entity_id=deal.id,
            summary=f"Deal moved {old} → {stage.value}",
        )
        # Domain event via the transactional outbox (ids only — no PII).
        events.enqueue(db, "deal.stage_changed", org_id,
                       {"deal_id": deal.id, "contact_id": deal.contact_id, "from": old, "to": stage.value})
    db.commit()

    # Stage-triggered sequences: enroll the deal's contact on entering a stage.
    if changed:
        seqs = db.execute(
            select(Sequence).where(
                Sequence.organization_id == org_id,
                Sequence.active.is_(True),
                Sequence.trigger == SequenceTrigger.DEAL_STAGE,
                Sequence.trigger_stage == stage,
            )
        ).scalars().all()
        for seq in seqs:
            sequences_service.enroll(db, seq, deal.contact_id)
        if seqs:
            db.commit()

    contact = db.get(Contact, deal.contact_id)
    return _deal_out(deal, contact, _org_commission_rate(db, org_id))


@router.patch("/orgs/{org_id}/deals/{deal_id}/details", response_model=DealOut)
def update_deal_details(
    org_id: str,
    deal_id: str,
    payload: DealUpdate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> DealOut:
    """Edit a deal's financials (loan amount, rate, product, lender, closing
    date, commission rate). Commission rate may be sent as null to clear a
    per-deal override and fall back to the org default."""
    require_org(user, org_id)
    deal = db.get(Deal, deal_id)
    if deal is None or deal.organization_id != org_id:
        raise HTTPException(status_code=404, detail="deal not found")

    data = payload.model_dump(exclude_unset=True)
    if "segment" in data and not segments.is_valid(data["segment"]):
        raise HTTPException(status_code=422, detail="unknown mortgage segment")
    for field in ("loan_amount", "interest_rate", "product", "segment", "lender",
                  "closing_date", "renewal_date", "commission_rate"):
        if field in data:
            value = data[field]
            if field in ("product", "lender", "segment") and isinstance(value, str):
                value = value.strip() or None
            setattr(deal, field, value)
    # A new/changed renewal date starts a fresh nudge cycle.
    if "renewal_date" in data:
        deal.renewal_nudged_at = None
    if data:
        audit.record(
            db, org_id=org_id, actor=user, request=request,
            action="deal.updated", entity_type="deal", entity_id=deal.id,
            summary=f"Updated deal details ({', '.join(sorted(data))})",
        )
    db.commit()
    db.refresh(deal)
    contact = db.get(Contact, deal.contact_id)
    return _deal_out(deal, contact, _org_commission_rate(db, org_id))


# --- Lenders (brokerage-managed list; agents pick from it on a deal) ---
@router.get("/orgs/{org_id}/lenders", response_model=list[LenderOut])
def list_lenders(org_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[Lender]:
    require_org(user, org_id)
    lenders_service.ensure_defaults(db, org_id)  # seed on first access (covers any gap)
    db.commit()
    return list(
        db.execute(
            select(Lender).where(Lender.organization_id == org_id).order_by(Lender.name)
        ).scalars().all()
    )


@router.post("/orgs/{org_id}/lenders", response_model=LenderOut, status_code=201)
def create_lender(org_id: str, payload: LenderCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> Lender:
    require_org(user, org_id)
    name = payload.name.strip()
    existing = db.execute(
        select(Lender).where(Lender.organization_id == org_id, func.lower(Lender.name) == name.lower())
    ).scalar_one_or_none()
    if existing is not None:
        return existing
    lender = Lender(organization_id=org_id, name=name)
    db.add(lender)
    db.commit()
    db.refresh(lender)
    return lender


@router.delete("/orgs/{org_id}/lenders/{lender_id}", status_code=204)
def delete_lender(org_id: str, lender_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> None:
    require_org(user, org_id)
    lender = db.get(Lender, lender_id)
    if lender is None or lender.organization_id != org_id:
        raise HTTPException(status_code=404, detail="lender not found")
    db.delete(lender)
    db.commit()


# --- Generic brokerage option lists (deal products, …) ---
def _check_kind(kind: str) -> None:
    if kind not in org_options.KINDS:
        raise HTTPException(status_code=404, detail="unknown option list")


@router.get("/orgs/{org_id}/options/{kind}", response_model=list[OrgOptionOut])
def list_options(org_id: str, kind: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[OrgOption]:
    require_org(user, org_id)
    _check_kind(kind)
    org_options.ensure_defaults(db, org_id, kind)  # seed on first access
    db.commit()
    return list(
        db.execute(
            select(OrgOption)
            .where(OrgOption.organization_id == org_id, OrgOption.kind == kind)
            .order_by(OrgOption.name)
        ).scalars().all()
    )


@router.post("/orgs/{org_id}/options/{kind}", response_model=OrgOptionOut, status_code=201)
def create_option(org_id: str, kind: str, payload: OrgOptionCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> OrgOption:
    require_org(user, org_id)
    _check_kind(kind)
    name = payload.name.strip()
    existing = db.execute(
        select(OrgOption).where(
            OrgOption.organization_id == org_id, OrgOption.kind == kind,
            func.lower(OrgOption.name) == name.lower(),
        )
    ).scalar_one_or_none()
    if existing is not None:
        return existing
    opt = OrgOption(organization_id=org_id, kind=kind, name=name)
    db.add(opt)
    db.commit()
    db.refresh(opt)
    return opt


@router.delete("/orgs/{org_id}/options/{kind}/{option_id}", status_code=204)
def delete_option(org_id: str, kind: str, option_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> None:
    require_org(user, org_id)
    opt = db.get(OrgOption, option_id)
    if opt is None or opt.organization_id != org_id or opt.kind != kind:
        raise HTTPException(status_code=404, detail="option not found")
    db.delete(opt)
    db.commit()


@router.post("/orgs/{org_id}/deals", response_model=DealOut, status_code=201)
def create_deal(
    org_id: str,
    payload: DealCreate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> DealOut:
    require_org(user, org_id)
    contact = db.get(Contact, payload.contact_id)
    if contact is None or contact.organization_id != org_id:
        raise HTTPException(status_code=404, detail="contact not found")
    # Can't start a deal on a client you can't see.
    if not agent_sees_all(user, db.get(Organization, org_id)) and contact.owner_id != user.id:
        raise HTTPException(status_code=404, detail="contact not found")
    try:
        stage = DealStage(payload.stage)
    except ValueError as err:
        raise HTTPException(status_code=422, detail="invalid stage") from err
    if not segments.is_valid(payload.segment):
        raise HTTPException(status_code=422, detail="unknown mortgage segment")

    deal = Deal(
        organization_id=org_id,
        contact_id=payload.contact_id,
        owner_id=contact.owner_id or user.id,
        stage=stage,
        product=(payload.product or "").strip() or None,
        segment=payload.segment or None,
        loan_amount=payload.loan_amount,
        interest_rate=payload.interest_rate,
        lender=(payload.lender or "").strip() or None,
        closing_date=payload.closing_date,
        commission_rate=payload.commission_rate,
    )
    db.add(deal)
    db.flush()
    db.add(
        DealApplicant(
            organization_id=org_id,
            deal_id=deal.id,
            contact_id=contact.id,
            role=ApplicantRole.PRIMARY,
            order=0,
        )
    )
    name = " ".join(filter(None, [contact.first_name, contact.last_name]))
    audit.record(
        db, org_id=org_id, actor=user, request=request,
        action="deal.created", entity_type="deal", entity_id=deal.id,
        summary=f"Created {stage.value} deal for {name}"
        + (f" ({payload.product})" if payload.product else ""),
    )
    db.commit()
    db.refresh(deal)
    return _deal_out(deal, contact, _org_commission_rate(db, org_id))


def _checklist_out(db: Session, item: ChecklistItem) -> ChecklistItemOut:
    doc = db.get(Document, item.document_id) if item.document_id else None
    name = None
    if item.applicant_contact_id:
        c = db.get(Contact, item.applicant_contact_id)
        if c is not None:
            name = " ".join(filter(None, [c.first_name, c.last_name]))
    return ChecklistItemOut(**checklist.item_view(item, doc, applicant_name=name))


def _get_deal(db: Session, org_id: str, deal_id: str) -> Deal:
    deal = db.get(Deal, deal_id)
    if deal is None or deal.organization_id != org_id:
        raise HTTPException(status_code=404, detail="deal not found")
    return deal


def _applicant_out(db: Session, a: DealApplicant) -> ApplicantOut:
    c = db.get(Contact, a.contact_id)
    name = " ".join(filter(None, [c.first_name, c.last_name])) if c else "(removed)"
    return ApplicantOut(
        id=a.id,
        contact_id=a.contact_id,
        name=name,
        email=c.email if c else None,
        role=a.role.value,
        is_primary=a.role == ApplicantRole.PRIMARY,
        order=a.order,
    )


def _list_applicants(db: Session, deal_id: str) -> list[DealApplicant]:
    return list(
        db.execute(
            select(DealApplicant)
            .where(DealApplicant.deal_id == deal_id)
            .order_by(DealApplicant.order, DealApplicant.created_at)
        ).scalars().all()
    )


@router.get("/orgs/{org_id}/deals/{deal_id}/applicants", response_model=list[ApplicantOut])
def list_applicants(
    org_id: str,
    deal_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[ApplicantOut]:
    require_org(user, org_id)
    _get_deal(db, org_id, deal_id)
    return [_applicant_out(db, a) for a in _list_applicants(db, deal_id)]


@router.post("/orgs/{org_id}/deals/{deal_id}/applicants", response_model=ApplicantOut, status_code=201)
def add_applicant(
    org_id: str,
    deal_id: str,
    payload: ApplicantAdd,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ApplicantOut:
    require_org(user, org_id)
    _get_deal(db, org_id, deal_id)
    try:
        role = ApplicantRole(payload.role)
    except ValueError as err:
        raise HTTPException(status_code=422, detail="invalid role") from err
    if role == ApplicantRole.PRIMARY:
        raise HTTPException(status_code=422, detail="use make_primary to change the primary applicant")

    # Resolve or create the person.
    if payload.contact_id:
        contact = db.get(Contact, payload.contact_id)
        if contact is None or contact.organization_id != org_id:
            raise HTTPException(status_code=404, detail="contact not found")
    else:
        if not (payload.first_name or "").strip():
            raise HTTPException(status_code=422, detail="first name or an existing contact is required")
        contact = Contact(
            organization_id=org_id,
            first_name=payload.first_name.strip(),
            last_name=(payload.last_name or "").strip() or None,
            email=(payload.email or "").strip().lower() or None,
            phone=normalize_phone_ca(payload.phone) if payload.phone else None,
            owner_id=user.id,
        )
        db.add(contact)
        db.flush()

    # Already on this deal?
    existing = db.execute(
        select(DealApplicant).where(
            DealApplicant.deal_id == deal_id, DealApplicant.contact_id == contact.id
        )
    ).scalars().first()
    if existing is not None:
        raise HTTPException(status_code=409, detail="already an applicant on this deal")

    count = len(_list_applicants(db, deal_id))
    applicant = DealApplicant(
        organization_id=org_id, deal_id=deal_id, contact_id=contact.id, role=role, order=count
    )
    db.add(applicant)
    name = " ".join(filter(None, [contact.first_name, contact.last_name]))
    audit.record(
        db, org_id=org_id, actor=user, request=request,
        action="applicant.added", entity_type="deal", entity_id=deal_id,
        summary=f"Added {role.value.replace('_', ' ').lower()} {name} to the application",
    )
    db.commit()
    db.refresh(applicant)
    return _applicant_out(db, applicant)


@router.patch("/orgs/{org_id}/deals/{deal_id}/applicants/{applicant_id}", response_model=ApplicantOut)
def update_applicant(
    org_id: str,
    deal_id: str,
    applicant_id: str,
    payload: ApplicantUpdate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ApplicantOut:
    require_org(user, org_id)
    deal = _get_deal(db, org_id, deal_id)
    applicant = db.get(DealApplicant, applicant_id)
    if applicant is None or applicant.deal_id != deal_id:
        raise HTTPException(status_code=404, detail="applicant not found")

    if payload.make_primary:
        # Demote the current primary, promote this one, update the deal pointer.
        for a in _list_applicants(db, deal_id):
            if a.role == ApplicantRole.PRIMARY:
                a.role = ApplicantRole.CO_BORROWER
        applicant.role = ApplicantRole.PRIMARY
        deal.contact_id = applicant.contact_id
    elif payload.role is not None:
        try:
            role = ApplicantRole(payload.role)
        except ValueError as err:
            raise HTTPException(status_code=422, detail="invalid role") from err
        if applicant.role == ApplicantRole.PRIMARY and role != ApplicantRole.PRIMARY:
            raise HTTPException(status_code=422, detail="set another applicant primary first")
        if role == ApplicantRole.PRIMARY:
            raise HTTPException(status_code=422, detail="use make_primary")
        applicant.role = role

    audit.record(
        db, org_id=org_id, actor=user, request=request,
        action="applicant.role_changed", entity_type="deal", entity_id=deal_id,
        summary=f"Changed an applicant's role to {applicant.role.value.replace('_', ' ').lower()}",
    )
    db.commit()
    db.refresh(applicant)
    return _applicant_out(db, applicant)


@router.delete("/orgs/{org_id}/deals/{deal_id}/applicants/{applicant_id}", status_code=204)
def remove_applicant(
    org_id: str,
    deal_id: str,
    applicant_id: str,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    require_org(user, org_id)
    _get_deal(db, org_id, deal_id)
    applicant = db.get(DealApplicant, applicant_id)
    if applicant is None or applicant.deal_id != deal_id:
        raise HTTPException(status_code=404, detail="applicant not found")
    if applicant.role == ApplicantRole.PRIMARY:
        raise HTTPException(status_code=422, detail="set another applicant primary before removing the primary")
    audit.record(
        db, org_id=org_id, actor=user, request=request,
        action="applicant.removed", entity_type="deal", entity_id=deal_id,
        summary="Removed an applicant from the application",
    )
    db.delete(applicant)
    db.commit()


@router.get("/orgs/{org_id}/deals/{deal_id}/checklist", response_model=list[ChecklistItemOut])
def list_checklist(
    org_id: str,
    deal_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[ChecklistItemOut]:
    require_org(user, org_id)
    _get_deal(db, org_id, deal_id)
    items = db.execute(
        select(ChecklistItem)
        .where(ChecklistItem.organization_id == org_id, ChecklistItem.deal_id == deal_id)
        .order_by(ChecklistItem.created_at)
    ).scalars().all()
    return [_checklist_out(db, i) for i in items]


@router.post("/orgs/{org_id}/deals/{deal_id}/checklist", response_model=ChecklistItemOut, status_code=201)
def add_checklist_item(
    org_id: str,
    deal_id: str,
    payload: ChecklistItemCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ChecklistItemOut:
    require_org(user, org_id)
    _get_deal(db, org_id, deal_id)
    try:
        dtype = DocumentType(payload.doc_type)
    except ValueError as err:
        raise HTTPException(status_code=422, detail="invalid document type") from err
    label = (payload.label or "").strip() or checklist.default_label(payload.doc_type)
    who = (payload.applicant_contact_id or "").strip() or None
    if who is not None:
        on_deal = db.execute(
            select(DealApplicant).where(
                DealApplicant.deal_id == deal_id, DealApplicant.contact_id == who
            )
        ).scalars().first()
        if on_deal is None:
            raise HTTPException(status_code=422, detail="applicant is not on this deal")
    item = ChecklistItem(
        organization_id=org_id,
        deal_id=deal_id,
        label=label,
        doc_type=dtype,
        required=payload.required,
        applicant_contact_id=who,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _checklist_out(db, item)


@router.post("/orgs/{org_id}/deals/{deal_id}/checklist/seed", response_model=list[ChecklistItemOut])
def seed_checklist(
    org_id: str,
    deal_id: str,
    applicant_contact_id: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[ChecklistItemOut]:
    """Add the default Canadian starter checklist (optionally for one applicant),
    skipping (label, applicant) pairs already present."""
    require_org(user, org_id)
    _get_deal(db, org_id, deal_id)
    who = (applicant_contact_id or "").strip() or None
    if who is not None:
        on_deal = db.execute(
            select(DealApplicant).where(
                DealApplicant.deal_id == deal_id, DealApplicant.contact_id == who
            )
        ).scalars().first()
        if on_deal is None:
            raise HTTPException(status_code=422, detail="applicant is not on this deal")
    existing = {
        (i.label, i.applicant_contact_id)
        for i in db.execute(
            select(ChecklistItem).where(
                ChecklistItem.organization_id == org_id, ChecklistItem.deal_id == deal_id
            )
        ).scalars().all()
    }
    for label, dtype in checklist.DEFAULT_ITEMS:
        if (label, who) not in existing:
            db.add(
                ChecklistItem(
                    organization_id=org_id,
                    deal_id=deal_id,
                    label=label,
                    doc_type=DocumentType(dtype),
                    applicant_contact_id=who,
                )
            )
    db.commit()
    items = db.execute(
        select(ChecklistItem)
        .where(ChecklistItem.organization_id == org_id, ChecklistItem.deal_id == deal_id)
        .order_by(ChecklistItem.created_at)
    ).scalars().all()
    return [_checklist_out(db, i) for i in items]


@router.delete("/orgs/{org_id}/deals/{deal_id}/checklist/{item_id}", status_code=204)
def delete_checklist_item(
    org_id: str,
    deal_id: str,
    item_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    require_org(user, org_id)
    item = db.get(ChecklistItem, item_id)
    if item is None or item.organization_id != org_id or item.deal_id != deal_id:
        raise HTTPException(status_code=404, detail="checklist item not found")
    db.delete(item)
    db.commit()


@router.get("/orgs/{org_id}/contacts/{contact_id}/portal-link", response_model=PortalLink)
def contact_portal_link(
    org_id: str,
    contact_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> PortalLink:
    """The opaque token for the client's self-service portal link."""
    require_org(user, org_id)
    contact = db.get(Contact, contact_id)
    if contact is None or contact.organization_id != org_id:
        raise HTTPException(status_code=404, detail="contact not found")
    return PortalLink(token=contact.portal_token)


@router.get("/orgs/{org_id}/contacts", response_model=list[ContactRow])
def list_contacts(
    org_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[Contact]:
    require_org(user, org_id)
    stmt = select(Contact).where(Contact.organization_id == org_id)
    # Agents see only their own clients unless the brokerage opens visibility.
    if not agent_sees_all(user, db.get(Organization, org_id)):
        stmt = stmt.where(Contact.owner_id == user.id)
    stmt = stmt.order_by(Contact.created_at.desc())
    return list(db.execute(stmt).scalars().all())


@router.post("/orgs/{org_id}/contacts", response_model=ContactRow, status_code=201)
def create_contact(
    org_id: str,
    payload: ContactCreate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Contact:
    """Create a contact directly (e.g. inline from the lead/appointment/deal forms).
    Defaults the owner to the acting user; only admins may assign another owner."""
    require_org(user, org_id)
    owner_id = user.id
    if payload.owner_id and payload.owner_id != user.id:
        if not is_admin(user):
            raise HTTPException(status_code=403, detail="only an admin can assign another owner")
        owner = db.get(User, payload.owner_id)
        if owner is None or owner.organization_id != org_id:
            raise HTTPException(status_code=404, detail="owner not found")
        owner_id = owner.id
    contact = Contact(
        organization_id=org_id,
        first_name=payload.first_name,
        last_name=(payload.last_name or "").strip() or None,
        email=payload.email,
        phone=payload.phone,
        address=(payload.address or "").strip() or None,
        owner_id=owner_id,
    )
    db.add(contact)
    db.flush()
    audit.record(
        db, org_id=org_id, actor=user, request=request,
        action="contact.created", entity_type="contact", entity_id=contact.id,
        summary=f"Created contact {contact.first_name} {contact.last_name or ''}".strip(),
    )
    db.commit()
    db.refresh(contact)
    return contact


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
    # Scope: an agent may only open their own clients unless visibility is open.
    if not agent_sees_all(user, db.get(Organization, org_id)) and contact.owner_id != user.id:
        raise HTTPException(status_code=404, detail="contact not found")

    # Every deal this person is on — as the primary (Deal.contact_id) OR as any
    # applicant (co-borrower/guarantor). One person can have multiple mortgages.
    app_deal_ids = db.execute(
        select(DealApplicant.deal_id).where(
            DealApplicant.organization_id == org_id,
            DealApplicant.contact_id == contact_id,
        )
    ).scalars().all()
    deals = db.execute(
        select(Deal)
        .where(
            Deal.organization_id == org_id,
            or_(Deal.contact_id == contact_id, Deal.id.in_(app_deal_ids)),
        )
        .order_by(Deal.created_at)
    ).scalars().all()
    org_rate = _org_commission_rate(db, org_id)

    # Applicant names (group) + the primary contact for each of those deals.
    deal_ids = [d.id for d in deals]
    names_by_deal: dict[str, list[str]] = {}
    if deal_ids:
        for a, c in db.execute(
            select(DealApplicant, Contact)
            .join(Contact, DealApplicant.contact_id == Contact.id)
            .where(DealApplicant.deal_id.in_(deal_ids))
            .order_by(DealApplicant.order, DealApplicant.created_at)
        ).all():
            names_by_deal.setdefault(a.deal_id, []).append(
                " ".join(filter(None, [c.first_name, c.last_name]))
            )
    deals_out = [
        _deal_out(d, db.get(Contact, d.contact_id) or contact, org_rate, names_by_deal.get(d.id))
        for d in deals
    ]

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
        deals=deals_out,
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


def _org_logo_url(org_id: str, org) -> str | None:
    """Absolute URL to the org's logo (for emails), or None if no logo set."""
    if org is not None and getattr(org, "has_logo", False):
        return f"{settings.web_base_url}/api/org-logo/{org_id}"
    return None


def _org_person_url(org_id: str, org) -> str | None:
    """Absolute URL to the org's person headshot (for emails), or None."""
    if org is not None and getattr(org, "has_person_image", False):
        return f"{settings.web_base_url}/api/org-photo/{org_id}"
    return None


def _agent_photo_url(user_id: str) -> str:
    return f"{settings.web_base_url}/api/agent-photo/{user_id}"


def _render_email(
    org, org_id: str, acting_user, subject_tpl: str, body_tpl: str, recipient_ctx: dict,
    signature_override: str | None = None,
) -> tuple[str, str]:
    """Render (subject, html). Branding is resolved from the acting agent + the
    brokerage (agent's own when the brokerage allows it, else the brokerage's).
    The signature becomes a styled block when the body opts in via {{signature}}."""
    allow = bool(org and org.allow_agent_branding)
    brand, sig_src, use_agent_photo = email_render.resolve_brand(org, acting_user, allow)
    base = {**templating.org_context(brand), **recipient_ctx}
    subject = templating.render(subject_tpl, base)
    body = templating.render(body_tpl, {**base, "signature": ""})
    sig_text = None
    if templating.has_signature(body_tpl):
        src = signature_override if signature_override is not None else sig_src
        sig_text = templating.render(src or templating.DEFAULT_SIGNATURE, base)
    logo_url = _org_logo_url(org_id, org)
    person_url = (
        _agent_photo_url(acting_user.id)
        if (use_agent_photo and acting_user is not None)
        else _org_person_url(org_id, org)
    )
    html = email_render.render_email_html(body, brand, logo_url, person_url, sig_text)
    return subject, html


@router.post("/orgs/{org_id}/email/preview")
def preview_email(
    org_id: str,
    payload: EmailPreviewIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Render a template with sample data into the final HTML email (for the
    in-app preview — same layout + merge fields + signature as a real send)."""
    require_org(user, org_id)
    org = db.get(Organization, org_id)
    recipient = {
        "first_name": "Jordan",
        "last_name": "Rivera",
        "full_name": "Jordan Rivera",
        "email": "jordan@example.com",
        "agent": user.name or user.email,
    }
    subject, html = _render_email(
        org, org_id, user, payload.subject, payload.body, recipient, payload.signature
    )
    return {"subject": subject, "html": html}


@router.post(
    "/orgs/{org_id}/contacts/{contact_id}/email",
    response_model=ActivityOut,
    status_code=201,
)
def send_contact_email(
    org_id: str,
    contact_id: str,
    payload: EmailSend,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Activity:
    """Send an email to a contact and log it on their timeline (Phase 2)."""

    require_org(user, org_id)
    contact = db.get(Contact, contact_id)
    if contact is None or contact.organization_id != org_id:
        raise HTTPException(status_code=404, detail="contact not found")
    if not contact.email:
        raise HTTPException(status_code=422, detail="contact has no email address")

    org = db.get(Organization, org_id)
    recipient = {
        "first_name": contact.first_name or "",
        "last_name": contact.last_name or "",
        "full_name": " ".join(filter(None, [contact.first_name, contact.last_name])),
        "email": contact.email or "",
        "agent": user.name or user.email,
    }
    subject, html_body = _render_email(org, org_id, user, payload.subject, payload.body, recipient)
    if not email_service.send_email(contact.email, subject, html_body):
        raise HTTPException(status_code=502, detail="email send failed")

    activity = Activity(
        organization_id=org_id,
        contact_id=contact_id,
        type=ActivityType.EMAIL,
        body=f"Sent email: {subject}",
    )
    db.add(activity)
    db.commit()
    db.refresh(activity)
    return activity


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


def _task_row(task: Task, contact: Contact | None) -> TaskRow:
    name = None
    if contact is not None:
        name = " ".join(filter(None, [contact.first_name, contact.last_name]))
    return TaskRow(
        id=task.id,
        title=task.title,
        due_at=task.due_at,
        done=task.done,
        contact_id=task.contact_id,
        contact_name=name,
        created_at=task.created_at,
    )


@router.get("/orgs/{org_id}/tasks", response_model=list[TaskRow])
def list_tasks(
    org_id: str,
    status: str = "open",
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[TaskRow]:
    require_org(user, org_id)
    stmt = (
        select(Task, Contact)
        .join(Contact, Task.contact_id == Contact.id, isouter=True)
        .where(Task.organization_id == org_id)
    )
    # In 'own' mode an agent sees only tasks assigned to them.
    if not agent_sees_all(user, db.get(Organization, org_id)):
        stmt = stmt.where(Task.assignee_id == user.id)
    if status == "open":
        stmt = stmt.where(Task.done.is_(False))
    elif status == "done":
        stmt = stmt.where(Task.done.is_(True))
    stmt = stmt.order_by(Task.done, Task.due_at.asc().nulls_last(), Task.created_at.desc())
    return [_task_row(t, c) for t, c in db.execute(stmt).all()]


@router.post("/orgs/{org_id}/tasks", response_model=TaskRow, status_code=201)
def create_task(
    org_id: str,
    payload: TaskCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> TaskRow:
    require_org(user, org_id)
    contact = None
    if payload.contact_id:
        contact = db.get(Contact, payload.contact_id)
        if contact is None or contact.organization_id != org_id:
            raise HTTPException(status_code=404, detail="contact not found")
    task = Task(
        organization_id=org_id,
        title=payload.title,
        due_at=payload.due_at,
        contact_id=payload.contact_id,
        assignee_id=user.id,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return _task_row(task, contact)


@router.patch("/orgs/{org_id}/tasks/{task_id}", response_model=TaskRow)
def update_task(
    org_id: str,
    task_id: str,
    payload: TaskUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> TaskRow:
    require_org(user, org_id)
    task = db.get(Task, task_id)
    if task is None or task.organization_id != org_id:
        raise HTTPException(status_code=404, detail="task not found")
    if payload.done is not None:
        task.done = payload.done
    if payload.title is not None and payload.title.strip():
        task.title = payload.title.strip()
    if payload.due_at is not None:
        task.due_at = payload.due_at
    db.commit()
    db.refresh(task)
    contact = db.get(Contact, task.contact_id) if task.contact_id else None
    return _task_row(task, contact)


@router.delete("/orgs/{org_id}/tasks/{task_id}", status_code=204)
def delete_task(
    org_id: str,
    task_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    require_org(user, org_id)
    task = db.get(Task, task_id)
    if task is None or task.organization_id != org_id:
        raise HTTPException(status_code=404, detail="task not found")
    db.delete(task)
    db.commit()


MAX_DOC_BYTES = 15 * 1024 * 1024  # 15 MB


@router.post(
    "/orgs/{org_id}/contacts/{contact_id}/documents",
    response_model=DocumentOut,
    status_code=201,
)
async def upload_document(
    org_id: str,
    contact_id: str,
    doc_type: str = Form("OTHER"),
    name: str = Form(""),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Document:
    require_org(user, org_id)
    contact = db.get(Contact, contact_id)
    if contact is None or contact.organization_id != org_id:
        raise HTTPException(status_code=404, detail="contact not found")
    try:
        dtype = DocumentType(doc_type)
    except ValueError as err:
        raise HTTPException(status_code=422, detail="invalid document type") from err

    data = await file.read()
    if not data:
        raise HTTPException(status_code=422, detail="empty file")
    if len(data) > MAX_DOC_BYTES:
        raise HTTPException(status_code=413, detail="file too large (max 15 MB)")

    key = storage.save_file(org_id, file.filename or "document", data)
    doc = Document(
        organization_id=org_id,
        contact_id=contact_id,
        doc_type=dtype,
        name=(name or "").strip() or None,
        filename=file.filename or "document",
        content_type=file.content_type,
        storage_key=key,
        status=DocumentStatus.PENDING,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    # Extract off the request path (Celery worker). If the broker is
    # unreachable the doc simply stays PENDING for manual entry.
    try:
        extract_document.delay(doc.id)
    except Exception:  # noqa: BLE001, S110 - never fail the upload on a broker hiccup
        pass
    db.refresh(doc)  # picks up eager-mode result when CELERY_EAGER is set
    return doc


@router.get("/orgs/{org_id}/contacts/{contact_id}/documents", response_model=list[DocumentOut])
def list_documents(
    org_id: str,
    contact_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[Document]:
    require_org(user, org_id)
    rows = db.execute(
        select(Document)
        .where(Document.organization_id == org_id, Document.contact_id == contact_id)
        .order_by(Document.created_at.desc())
    ).scalars().all()
    return list(rows)


@router.patch("/orgs/{org_id}/documents/{doc_id}", response_model=DocumentOut)
def confirm_document(
    org_id: str,
    doc_id: str,
    payload: DocumentConfirm,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Document:
    """Agent reviews/corrects the extracted fields and confirms them (human in the loop)."""
    require_org(user, org_id)
    doc = db.get(Document, doc_id)
    if doc is None or doc.organization_id != org_id:
        raise HTTPException(status_code=404, detail="document not found")
    if payload.extracted is not None:
        doc.extracted = payload.extracted
    doc.status = DocumentStatus.CONFIRMED
    doc.confirmed_by = user.id
    doc.confirmed_at = datetime.now(UTC)
    # Record the confirmation, not the values (financial PII stays out of the trail).
    audit.record(
        db, org_id=org_id, actor=user, request=request,
        action="document.confirmed", entity_type="document", entity_id=doc.id,
        summary=f"Confirmed {doc.doc_type.value} document “{doc.filename}”",
    )
    db.commit()
    db.refresh(doc)
    return doc


@router.get("/orgs/{org_id}/documents/{doc_id}/download")
def download_document(
    org_id: str,
    doc_id: str,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Download the original file. Redirects to a short-lived signed URL when the
    storage backend supports it; otherwise streams the (decrypted) bytes."""
    require_org(user, org_id)
    doc = db.get(Document, doc_id)
    if doc is None or doc.organization_id != org_id:
        raise HTTPException(status_code=404, detail="document not found")

    audit.record(
        db, org_id=org_id, actor=user, request=request,
        action="document.downloaded", entity_type="document", entity_id=doc.id,
        summary=f"Downloaded {doc.doc_type.value} document “{doc.filename}”",
    )
    db.commit()

    url = storage.signed_url(doc.storage_key, doc.filename)
    if url:
        return RedirectResponse(url, status_code=307)
    try:
        data = storage.read_file(doc.storage_key)
    except Exception as err:
        raise HTTPException(status_code=404, detail="file not found") from err
    return Response(
        content=data,
        media_type=doc.content_type or "application/octet-stream",
        headers={"Content-Disposition": f'attachment; filename="{doc.filename}"'},
    )


@router.get("/orgs/{org_id}/sequences", response_model=list[SequenceOut])
def list_sequences(
    org_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[SequenceOut]:
    require_org(user, org_id)
    seqs = db.execute(
        select(Sequence).where(Sequence.organization_id == org_id).order_by(Sequence.name)
    ).scalars().all()
    return [
        SequenceOut(
            id=s.id,
            name=s.name,
            trigger=s.trigger.value,
            trigger_stage=s.trigger_stage.value if s.trigger_stage else None,
            active=s.active,
            step_count=len(s.steps),
        )
        for s in seqs
    ]


def _enrollment_out(db: Session, e: SequenceEnrollment) -> EnrollmentOut:
    seq = db.get(Sequence, e.sequence_id)
    return EnrollmentOut(
        id=e.id,
        sequence_id=e.sequence_id,
        sequence_name=seq.name if seq else "—",
        status=e.status.value,
        current_step=e.current_step,
        step_count=len(seq.steps) if seq else 0,
        next_run_at=e.next_run_at,
    )


@router.get(
    "/orgs/{org_id}/contacts/{contact_id}/enrollments", response_model=list[EnrollmentOut]
)
def list_enrollments(
    org_id: str,
    contact_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[EnrollmentOut]:
    require_org(user, org_id)
    rows = db.execute(
        select(SequenceEnrollment)
        .where(
            SequenceEnrollment.organization_id == org_id,
            SequenceEnrollment.contact_id == contact_id,
        )
        .order_by(SequenceEnrollment.created_at.desc())
    ).scalars().all()
    return [_enrollment_out(db, e) for e in rows]


@router.post(
    "/orgs/{org_id}/contacts/{contact_id}/enrollments",
    response_model=EnrollmentOut,
    status_code=201,
)
def enroll_contact(
    org_id: str,
    contact_id: str,
    payload: EnrollRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> EnrollmentOut:
    require_org(user, org_id)
    contact = db.get(Contact, contact_id)
    if contact is None or contact.organization_id != org_id:
        raise HTTPException(status_code=404, detail="contact not found")
    seq = db.get(Sequence, payload.sequence_id)
    if seq is None or seq.organization_id != org_id:
        raise HTTPException(status_code=404, detail="sequence not found")
    enrollment = sequences_service.enroll(db, seq, contact_id)
    db.commit()
    db.refresh(enrollment)
    return _enrollment_out(db, enrollment)


@router.get("/orgs/{org_id}/templates", response_model=list[TemplateOut])
def list_templates(
    org_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[EmailTemplate]:
    require_org(user, org_id)
    rows = db.execute(
        select(EmailTemplate)
        .where(EmailTemplate.organization_id == org_id)
        .order_by(EmailTemplate.name)
    ).scalars().all()
    return list(rows)


@router.post("/orgs/{org_id}/templates", response_model=TemplateOut, status_code=201)
def create_template(
    org_id: str,
    payload: TemplateCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> EmailTemplate:
    require_org(user, org_id)
    tpl = EmailTemplate(
        organization_id=org_id,
        name=payload.name,
        subject=payload.subject,
        body=payload.body,
    )
    db.add(tpl)
    db.commit()
    db.refresh(tpl)
    return tpl


@router.patch("/orgs/{org_id}/templates/{template_id}", response_model=TemplateOut)
def update_template(
    org_id: str,
    template_id: str,
    payload: TemplateCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> EmailTemplate:
    require_org(user, org_id)
    tpl = db.get(EmailTemplate, template_id)
    if tpl is None or tpl.organization_id != org_id:
        raise HTTPException(status_code=404, detail="template not found")
    tpl.name, tpl.subject, tpl.body = payload.name, payload.subject, payload.body
    db.commit()
    db.refresh(tpl)
    return tpl


@router.delete("/orgs/{org_id}/templates/{template_id}", status_code=204)
def delete_template(
    org_id: str,
    template_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    require_org(user, org_id)
    tpl = db.get(EmailTemplate, template_id)
    if tpl is None or tpl.organization_id != org_id:
        raise HTTPException(status_code=404, detail="template not found")
    db.delete(tpl)
    db.commit()


# --- Sequence builder (CRUD) ---

def _sequence_detail(db: Session, seq: Sequence) -> SequenceDetail:
    steps = []
    for s in seq.steps:
        tpl = db.get(EmailTemplate, s.template_id)
        steps.append(
            SequenceStepOut(
                template_id=s.template_id,
                template_name=tpl.name if tpl else "—",
                delay_hours=s.delay_hours,
                step_order=s.step_order,
                channel=s.channel,
            )
        )
    return SequenceDetail(
        id=seq.id,
        name=seq.name,
        trigger=seq.trigger.value,
        trigger_stage=seq.trigger_stage.value if seq.trigger_stage else None,
        active=seq.active,
        steps=steps,
    )


def _apply_sequence(db: Session, seq: Sequence, org_id: str, payload: SequenceSave) -> None:
    try:
        trigger = SequenceTrigger(payload.trigger)
    except ValueError as err:
        raise HTTPException(status_code=422, detail="invalid trigger") from err
    stage = None
    if trigger == SequenceTrigger.DEAL_STAGE:
        if not payload.trigger_stage:
            raise HTTPException(status_code=422, detail="trigger_stage required for DEAL_STAGE")
        try:
            stage = DealStage(payload.trigger_stage)
        except ValueError as err:
            raise HTTPException(status_code=422, detail="invalid trigger_stage") from err

    seq.name = payload.name
    seq.trigger = trigger
    seq.trigger_stage = stage
    seq.active = payload.active

    # Replace steps wholesale (validate template ownership).
    seq.steps.clear()
    db.flush()
    for i, step in enumerate(payload.steps):
        tpl = db.get(EmailTemplate, step.template_id)
        if tpl is None or tpl.organization_id != org_id:
            raise HTTPException(status_code=422, detail="invalid template in steps")
        seq.steps.append(
            SequenceStep(
                step_order=i, delay_hours=max(0, step.delay_hours),
                template_id=step.template_id, channel=step.channel,
            )
        )


@router.post("/orgs/{org_id}/sequences", response_model=SequenceDetail, status_code=201)
def create_sequence(
    org_id: str,
    payload: SequenceSave,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> SequenceDetail:
    require_org(user, org_id)
    seq = Sequence(organization_id=org_id, name=payload.name)
    db.add(seq)
    _apply_sequence(db, seq, org_id, payload)
    db.commit()
    db.refresh(seq)
    return _sequence_detail(db, seq)


@router.get("/orgs/{org_id}/sequences/{sequence_id}", response_model=SequenceDetail)
def get_sequence(
    org_id: str,
    sequence_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> SequenceDetail:
    require_org(user, org_id)
    seq = db.get(Sequence, sequence_id)
    if seq is None or seq.organization_id != org_id:
        raise HTTPException(status_code=404, detail="sequence not found")
    return _sequence_detail(db, seq)


@router.patch("/orgs/{org_id}/sequences/{sequence_id}", response_model=SequenceDetail)
def update_sequence(
    org_id: str,
    sequence_id: str,
    payload: SequenceSave,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> SequenceDetail:
    require_org(user, org_id)
    seq = db.get(Sequence, sequence_id)
    if seq is None or seq.organization_id != org_id:
        raise HTTPException(status_code=404, detail="sequence not found")
    _apply_sequence(db, seq, org_id, payload)
    db.commit()
    db.refresh(seq)
    return _sequence_detail(db, seq)


@router.delete("/orgs/{org_id}/sequences/{sequence_id}", status_code=204)
def delete_sequence(
    org_id: str,
    sequence_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    require_org(user, org_id)
    seq = db.get(Sequence, sequence_id)
    if seq is None or seq.organization_id != org_id:
        raise HTTPException(status_code=404, detail="sequence not found")
    db.delete(seq)
    db.commit()


@router.get("/orgs/{org_id}/contacts/{contact_id}/income", response_model=ContactIncomeOut)
def contact_income(
    org_id: str,
    contact_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ContactIncomeOut:
    """Annual income derived from the contact's CONFIRMED documents (Phase 6 → 5)."""
    require_org(user, org_id)
    contact = db.get(Contact, contact_id)
    if contact is None or contact.organization_id != org_id:
        raise HTTPException(status_code=404, detail="contact not found")
    docs = db.execute(
        select(Document).where(
            Document.organization_id == org_id, Document.contact_id == contact_id
        )
    ).scalars().all()
    income, source = annual_income_from_documents(docs)
    return ContactIncomeOut(annual_income=income, source=source)


@router.get("/orgs/{org_id}/deals/{deal_id}/income", response_model=DealIncomeOut)
def deal_income(
    org_id: str,
    deal_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> DealIncomeOut:
    """Combined household qualifying income across the application's borrowers.

    PRIMARY + CO_BORROWER incomes (from each person's confirmed docs) are summed;
    a GUARANTOR is listed but not counted toward the borrowers' GDS/TDS."""
    require_org(user, org_id)
    _get_deal(db, org_id, deal_id)
    rows: list[DealIncomeRow] = []
    combined = 0.0
    borrowers = 0
    for a in _list_applicants(db, deal_id):
        docs = db.execute(
            select(Document).where(
                Document.organization_id == org_id, Document.contact_id == a.contact_id
            )
        ).scalars().all()
        income, source = annual_income_from_documents(docs)
        counted = a.role in (ApplicantRole.PRIMARY, ApplicantRole.CO_BORROWER)
        if counted:
            borrowers += 1
            combined += income or 0.0
        c = db.get(Contact, a.contact_id)
        rows.append(
            DealIncomeRow(
                contact_id=a.contact_id,
                name=" ".join(filter(None, [c.first_name, c.last_name])) if c else "(removed)",
                role=a.role.value,
                annual_income=income,
                source=source,
                counted=counted,
            )
        )
    return DealIncomeOut(
        combined_annual_income=round(combined, 2), borrower_count=borrowers, breakdown=rows
    )


def _assert_no_conflict(db, org_id, owner_id, start, end, exclude_id=None):
    """Raise 409 if the owner already has an overlapping meeting."""
    if owner_id is None:
        return
    stmt = select(Meeting).where(
        Meeting.organization_id == org_id,
        Meeting.owner_id == owner_id,
        Meeting.start_at < end,
        Meeting.end_at > start,
    )
    if exclude_id:
        stmt = stmt.where(Meeting.id != exclude_id)
    clash = db.execute(stmt).scalars().first()
    if clash is not None:
        raise HTTPException(
            status_code=409,
            detail=f"Conflicts with an existing appointment: {clash.title}",
        )


def _meeting_ics(meeting: Meeting) -> str:
    return ics.build_calendar(
        [
            ics.IcsEvent(
                uid=f"{meeting.id}@mortgagepine",
                summary=meeting.title,
                start=meeting.start_at,
                end=meeting.end_at,
                location=meeting.location,
                description=meeting.notes,
                attendees=[(a.email, a.name) for a in meeting.attendees],
            )
        ]
    )


def _send_ics_invite(email_to: str, meeting: Meeting) -> None:
    cal = _meeting_ics(meeting)
    email_service.send_email(
        email_to,
        f"Meeting scheduled: {meeting.title}",
        "<p>Your meeting is booked. The calendar invite is attached.</p>",
        attachments=[
            {
                "filename": "invite.ics",
                "content": base64.b64encode(cal.encode()).decode(),
                "content_type": "text/calendar",
            }
        ],
    )


def _send_attendee_invites(base_url: str, meeting: Meeting) -> None:
    """Email each invited guest an .ics plus one-click RSVP links."""
    base = base_url.rstrip("/")
    cal = _meeting_ics(meeting)
    when = f"{meeting.start_at:%b %d, %Y %H:%M} UTC"
    for a in meeting.attendees:
        yes = f"{base}/v1/rsvp/{a.token}?response=accept"
        no = f"{base}/v1/rsvp/{a.token}?response=decline"
        html = (
            f"<p>You're invited to <strong>{meeting.title}</strong> ({when}).</p>"
            f'<p><a href="{yes}">Accept</a> &nbsp;·&nbsp; <a href="{no}">Decline</a></p>'
            "<p>The calendar invite is attached.</p>"
        )
        email_service.send_email(
            a.email,
            f"Invitation: {meeting.title}",
            html,
            attachments=[
                {
                    "filename": "invite.ics",
                    "content": base64.b64encode(cal.encode()).decode(),
                    "content_type": "text/calendar",
                }
            ],
        )


@router.post(
    "/orgs/{org_id}/contacts/{contact_id}/meetings",
    response_model=MeetingOut,
    status_code=201,
)
def create_meeting(
    org_id: str,
    contact_id: str,
    payload: MeetingCreate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Meeting:
    require_org(user, org_id)
    contact = db.get(Contact, contact_id)
    if contact is None or contact.organization_id != org_id:
        raise HTTPException(status_code=404, detail="contact not found")

    org = db.get(Organization, org_id)
    tz_name = org.timezone if org else "UTC"
    duration = max(15, payload.duration_minutes)
    series_id = uuid4().hex if payload.repeat != "none" and payload.occurrences > 1 else None
    owner_id = contact.owner_id or user.id

    # Recur on the local wall-clock time, then convert each to UTC — this keeps
    # "every week at 9am" correct across daylight-saving transitions.
    occurrences = payload.occurrences if series_id else 1
    starts = [
        scheduling.to_utc(scheduling.add_recurrence(payload.start_at, payload.repeat, i), tz_name)
        for i in range(occurrences)
    ]
    first_start = starts[0]
    for s in starts:
        _assert_no_conflict(db, org_id, owner_id, s, s + timedelta(minutes=duration))

    first_meeting: Meeting | None = None
    for s in starts:
        meeting = Meeting(
            organization_id=org_id,
            contact_id=contact_id,
            owner_id=owner_id,
            title=payload.title,
            start_at=s,
            end_at=s + timedelta(minutes=duration),
            location=payload.location,
            notes=payload.notes,
            series_id=series_id,
        )
        for att in payload.attendees:
            meeting.attendees.append(MeetingAttendee(name=att.name, email=att.email))
        db.add(meeting)
        if first_meeting is None:
            first_meeting = meeting

    label = payload.title + (f" ×{occurrences}" if series_id else "")
    db.add(
        Activity(
            organization_id=org_id,
            contact_id=contact_id,
            type=ActivityType.MEETING,
            body=f"Scheduled: {label} ({first_start:%b %d, %Y %H:%M})",
        )
    )
    db.commit()
    db.refresh(first_meeting)

    # Best-effort provider-agnostic .ics invites for the first occurrence.
    if contact.email:
        _send_ics_invite(contact.email, first_meeting)
    if first_meeting.attendees:
        _send_attendee_invites(str(request.base_url), first_meeting)
    return first_meeting


@router.get("/orgs/{org_id}/contacts/{contact_id}/meetings", response_model=list[MeetingOut])
def list_meetings(
    org_id: str,
    contact_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[Meeting]:
    require_org(user, org_id)
    stmt = select(Meeting).where(
        Meeting.organization_id == org_id, Meeting.contact_id == contact_id
    )
    if not agent_sees_all(user, db.get(Organization, org_id)):
        stmt = stmt.where(Meeting.owner_id == user.id)
    return list(db.execute(stmt.order_by(Meeting.start_at)).scalars().all())


@router.get("/orgs/{org_id}/meetings", response_model=list[MeetingRow])
def list_org_meetings(
    org_id: str,
    scope: str = "upcoming",
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[MeetingRow]:
    """All appointments across the org (for the Calendar view)."""
    require_org(user, org_id)
    stmt = (
        select(Meeting, Contact)
        .join(Contact, Meeting.contact_id == Contact.id)
        .where(Meeting.organization_id == org_id)
    )
    if not agent_sees_all(user, db.get(Organization, org_id)):
        stmt = stmt.where(Meeting.owner_id == user.id)
    if scope == "upcoming":
        stmt = stmt.where(Meeting.end_at >= datetime.now())
    elif scope == "past":
        stmt = stmt.where(Meeting.end_at < datetime.now())
    stmt = stmt.order_by(Meeting.start_at)
    rows = db.execute(stmt).all()
    return [
        MeetingRow(
            id=m.id,
            title=m.title,
            start_at=m.start_at,
            end_at=m.end_at,
            location=m.location,
            contact_id=m.contact_id,
            contact_name=" ".join(filter(None, [c.first_name, c.last_name])),
            series_id=m.series_id,
        )
        for m, c in rows
    ]


@router.patch("/orgs/{org_id}/meetings/{meeting_id}", response_model=MeetingOut)
def update_meeting(
    org_id: str,
    meeting_id: str,
    payload: MeetingUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Meeting:
    require_org(user, org_id)
    meeting = db.get(Meeting, meeting_id)
    if meeting is None or meeting.organization_id != org_id:
        raise HTTPException(status_code=404, detail="meeting not found")
    old_len = max(15, int((meeting.end_at - meeting.start_at).total_seconds() // 60))
    if payload.title is not None and payload.title.strip():
        meeting.title = payload.title.strip()
    if payload.location is not None:
        meeting.location = payload.location.strip() or None
    if payload.notes is not None:
        meeting.notes = payload.notes.strip() or None
    if payload.start_at is not None:
        org = db.get(Organization, org_id)
        meeting.start_at = scheduling.to_utc(payload.start_at, org.timezone if org else "UTC")
    duration = payload.duration_minutes or old_len
    meeting.end_at = meeting.start_at + timedelta(minutes=max(15, duration))
    _assert_no_conflict(db, org_id, meeting.owner_id, meeting.start_at, meeting.end_at, exclude_id=meeting.id)
    db.commit()
    db.refresh(meeting)
    return meeting


@router.delete("/orgs/{org_id}/meetings/{meeting_id}", status_code=204)
def delete_meeting(
    org_id: str,
    meeting_id: str,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    require_org(user, org_id)
    meeting = db.get(Meeting, meeting_id)
    if meeting is None or meeting.organization_id != org_id:
        raise HTTPException(status_code=404, detail="meeting not found")
    audit.record(
        db, org_id=org_id, actor=user, request=request,
        action="meeting.deleted", entity_type="meeting", entity_id=meeting.id,
        summary=f"Deleted meeting “{meeting.title}”",
    )
    db.delete(meeting)
    db.commit()


@router.get("/orgs/{org_id}/settings", response_model=OrgSettings)
def get_org_settings(
    org_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Organization:
    require_org(user, org_id)
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="organization not found")
    return org


@router.patch("/orgs/{org_id}/settings", response_model=OrgSettings)
def update_org_settings(
    org_id: str,
    payload: OrgSettingsUpdate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Organization:
    require_org(user, org_id)
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="organization not found")
    data = payload.model_dump(exclude_unset=True)

    # Brokerage regulatory identity + the agent-branding policy are admin-only.
    brokerage_fields = {"legal_name", "license_number", "province",
                        "allow_agent_branding", "agent_data_scope", "custom_domain"}
    branding_fields = {"email_signature", "social_website", "social_linkedin",
                       "social_facebook", "social_instagram", "social_twitter"}
    if brokerage_fields & data.keys() and not is_admin(user):
        raise HTTPException(status_code=403, detail="only an admin can change brokerage settings")
    # When the brokerage disallows personal branding, only admins edit branding.
    if branding_fields & data.keys() and not is_admin(user) and not org.allow_agent_branding:
        raise HTTPException(
            status_code=403, detail="your brokerage controls website/social/signature branding"
        )

    if data.get("timezone"):
        org.timezone = data["timezone"].strip()
    for field in ("work_start_hour", "work_end_hour", "slot_minutes", "reminder_lead_minutes"):
        if field in data and data[field] is not None:
            setattr(org, field, data[field])
    if data.get("commission_rate") is not None:
        org.commission_rate = Decimal(str(data["commission_rate"]))
    if "allow_agent_branding" in data and data["allow_agent_branding"] is not None:
        org.allow_agent_branding = bool(data["allow_agent_branding"])
    if data.get("agent_data_scope") is not None:
        scope = str(data["agent_data_scope"]).strip().lower()
        if scope not in ("own", "org"):
            raise HTTPException(status_code=422, detail="agent_data_scope must be 'own' or 'org'")
        org.agent_data_scope = scope
    if "theme" in data:
        org.theme = data["theme"]
    if "custom_domain" in data:
        dom = (data["custom_domain"] or "").strip().lower().removeprefix("https://").removeprefix("http://").rstrip("/")
        if dom:
            clash = db.execute(
                select(Organization).where(
                    Organization.custom_domain == dom, Organization.id != org_id
                )
            ).scalar_one_or_none()
            if clash is not None:
                raise HTTPException(status_code=409, detail="that domain is already in use")
            org.custom_domain = dom
        else:
            org.custom_domain = None
    for f in ("legal_name", "license_number", "province"):
        if f in data:
            setattr(org, f, (data[f] or "").strip() or None)
    if "email_signature" in data:
        org.email_signature = (data["email_signature"] or "").strip() or None
    for f in ("social_website", "social_linkedin", "social_facebook",
              "social_instagram", "social_twitter"):
        if f in data:
            setattr(org, f, (data[f] or "").strip() or None)
    if "workdays" in data and data["workdays"] is not None:
        # normalize via the parser so bad input can't persist
        days = sorted(scheduling.parse_workdays(data["workdays"]))
        org.workdays = ",".join(str(d) for d in days)
    if org.work_end_hour <= org.work_start_hour:
        raise HTTPException(status_code=422, detail="end hour must be after start hour")
    if data:
        audit.record(
            db, org_id=org_id, actor=user, request=request,
            action="settings.updated", entity_type="organization", entity_id=org_id,
            summary=f"Updated calendar settings ({', '.join(sorted(data))})",
        )
    db.commit()
    db.refresh(org)
    return org


def _block_out(b: AvailabilityBlock) -> AvailabilityBlockOut:
    return AvailabilityBlockOut(
        id=b.id, day=b.day, start_minute=b.start_minute,
        end_minute=b.end_minute, note=b.note,
    )


@router.get("/orgs/{org_id}/availability/blocks", response_model=list[AvailabilityBlockOut])
def list_availability_blocks(
    org_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[AvailabilityBlockOut]:
    """Unavailability blocks (whole-day or timeslot) over the coming weeks."""
    require_org(user, org_id)
    rows = db.execute(
        select(AvailabilityBlock)
        .where(AvailabilityBlock.organization_id == org_id)
        .order_by(AvailabilityBlock.day, AvailabilityBlock.start_minute)
    ).scalars().all()
    return [_block_out(b) for b in rows]


@router.post("/orgs/{org_id}/availability/blocks", response_model=AvailabilityBlockOut)
def add_availability_block(
    org_id: str,
    payload: AvailabilityBlockCreate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AvailabilityBlockOut:
    """Block a whole day (start/end omitted) or a single timeslot on a date.
    Blocking a whole day clears any timeslot blocks already on that date."""
    require_org(user, org_id)
    whole_day = payload.start_minute is None or payload.end_minute is None
    if whole_day:
        # Supersede any existing blocks for the day with a single whole-day block.
        for b in db.execute(
            select(AvailabilityBlock).where(
                AvailabilityBlock.organization_id == org_id,
                AvailabilityBlock.day == payload.day,
            )
        ).scalars().all():
            db.delete(b)
    block = AvailabilityBlock(
        organization_id=org_id,
        day=payload.day,
        start_minute=None if whole_day else payload.start_minute,
        end_minute=None if whole_day else payload.end_minute,
        note=payload.note,
    )
    db.add(block)
    span = "the whole day" if whole_day else f"{payload.start_minute}–{payload.end_minute} min"
    audit.record(
        db, org_id=org_id, actor=user, request=request,
        action="availability.blocked", entity_type="organization", entity_id=org_id,
        summary=f"Blocked {span} on {payload.day.isoformat()} for booking",
    )
    db.commit()
    db.refresh(block)
    return _block_out(block)


@router.delete("/orgs/{org_id}/availability/blocks/{block_id}", status_code=204)
def remove_availability_block(
    org_id: str,
    block_id: str,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    """Free a previously blocked day/timeslot back up for booking."""
    require_org(user, org_id)
    block = db.get(AvailabilityBlock, block_id)
    if block is not None and block.organization_id == org_id:
        day_iso = block.day.isoformat()
        db.delete(block)
        audit.record(
            db, org_id=org_id, actor=user, request=request,
            action="availability.unblocked", entity_type="organization", entity_id=org_id,
            summary=f"Freed availability on {day_iso} back up for booking",
        )
        db.commit()


@router.get("/orgs/{org_id}/calendar-feed", response_model=CalendarFeed)
def calendar_feed_url(
    org_id: str,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> CalendarFeed:
    """The subscribable ICS URL — paste into any calendar app (Google/Outlook/Apple)."""
    require_org(user, org_id)
    org = db.get(Organization, org_id)
    base = str(request.base_url).rstrip("/")
    return CalendarFeed(
        url=f"{base}/v1/orgs/{org_id}/calendar.ics?token={org.ics_token}",
        timezone=org.timezone,
    )


@router.get("/orgs/{org_id}/webhook-info", response_model=WebhookInfo)
def webhook_info(
    org_id: str,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> WebhookInfo:
    """The inbound lead-webhook URL + token (admin/owner only — it's a secret)."""
    require_admin(user, org_id)
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="organization not found")
    base = str(request.base_url).rstrip("/")
    return WebhookInfo(
        url=f"{base}/v1/webhooks/leads/{org_id}",
        token=org.webhook_token,
    )


@router.get("/orgs/{org_id}/site", response_model=SiteContent)
def get_site_content(
    org_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Organization:
    require_org(user, org_id)
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="organization not found")
    return org


# --- Public-site content blocks (reorderable sections) ---
# user_id=None => brokerage-site blocks; a user id => that agent's site blocks.
def _blocks_for(db: Session, org_id: str, user_id: str | None = None) -> list[SiteBlock]:
    return list(
        db.execute(
            select(SiteBlock)
            .where(SiteBlock.organization_id == org_id, SiteBlock.user_id == user_id)
            .order_by(SiteBlock.position, SiteBlock.created_at)
        ).scalars().all()
    )


def _add_block(db: Session, org_id: str, payload: SiteBlockCreate, user_id: str | None) -> SiteBlock:
    last = db.execute(
        select(func.max(SiteBlock.position)).where(
            SiteBlock.organization_id == org_id, SiteBlock.user_id == user_id
        )
    ).scalar_one()
    block = SiteBlock(
        organization_id=org_id, user_id=user_id, kind=payload.kind,
        data=payload.data or {}, position=(last or 0) + 1,
    )
    db.add(block)
    db.commit()
    db.refresh(block)
    return block


@router.get("/orgs/{org_id}/site/blocks", response_model=list[SiteBlockOut])
def list_site_blocks(
    org_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[SiteBlock]:
    require_org(user, org_id)
    return _blocks_for(db, org_id)


@router.post("/orgs/{org_id}/site/blocks", response_model=SiteBlockOut, status_code=201)
def create_site_block(
    org_id: str,
    payload: SiteBlockCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> SiteBlock:
    require_org(user, org_id)
    return _add_block(db, org_id, payload, None)


@router.patch("/orgs/{org_id}/site/blocks/{block_id}", response_model=SiteBlockOut)
def update_site_block(
    org_id: str,
    block_id: str,
    payload: SiteBlockUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> SiteBlock:
    require_org(user, org_id)
    block = db.get(SiteBlock, block_id)
    if block is None or block.organization_id != org_id or block.user_id is not None:
        raise HTTPException(status_code=404, detail="block not found")
    if payload.data is not None:
        block.data = payload.data
    if payload.visible is not None:
        block.visible = payload.visible
    db.commit()
    db.refresh(block)
    return block


@router.delete("/orgs/{org_id}/site/blocks/{block_id}", status_code=204)
def delete_site_block(
    org_id: str,
    block_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    require_org(user, org_id)
    block = db.get(SiteBlock, block_id)
    if block is None or block.organization_id != org_id or block.user_id is not None:
        raise HTTPException(status_code=404, detail="block not found")
    db.delete(block)
    db.commit()


@router.post("/orgs/{org_id}/site/blocks/reorder", response_model=list[SiteBlockOut])
def reorder_site_blocks(
    org_id: str,
    payload: SiteBlockReorder,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[SiteBlock]:
    """Set block order from a list of ids (only this org's blocks are touched)."""
    require_org(user, org_id)
    owned = {b.id: b for b in _blocks_for(db, org_id)}
    pos = 1
    for bid in payload.ids:
        b = owned.get(bid)
        if b is not None:
            b.position = pos
            pos += 1
    db.commit()
    return _blocks_for(db, org_id)


# --- Individual agent site blocks (the agent edits their own) ---
def _require_agent_site(db: Session, user: User) -> Organization:
    """Agent may manage their own site when the brokerage allows agent branding
    (admins always may)."""
    org = db.get(Organization, user.organization_id)
    if not (is_admin(user) or (org is not None and org.allow_agent_branding)):
        raise HTTPException(
            status_code=403, detail="your brokerage hasn't enabled individual agent sites"
        )
    return org


@router.get("/users/me/site/blocks", response_model=list[SiteBlockOut])
def list_my_site_blocks(
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> list[SiteBlock]:
    return _blocks_for(db, user.organization_id, user.id)


@router.post("/users/me/site/blocks", response_model=SiteBlockOut, status_code=201)
def create_my_site_block(
    payload: SiteBlockCreate,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> SiteBlock:
    _require_agent_site(db, user)
    return _add_block(db, user.organization_id, payload, user.id)


@router.patch("/users/me/site/blocks/{block_id}", response_model=SiteBlockOut)
def update_my_site_block(
    block_id: str, payload: SiteBlockUpdate,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> SiteBlock:
    _require_agent_site(db, user)
    block = db.get(SiteBlock, block_id)
    if block is None or block.user_id != user.id:
        raise HTTPException(status_code=404, detail="block not found")
    if payload.data is not None:
        block.data = payload.data
    if payload.visible is not None:
        block.visible = payload.visible
    db.commit()
    db.refresh(block)
    return block


@router.delete("/users/me/site/blocks/{block_id}", status_code=204)
def delete_my_site_block(
    block_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> None:
    _require_agent_site(db, user)
    block = db.get(SiteBlock, block_id)
    if block is None or block.user_id != user.id:
        raise HTTPException(status_code=404, detail="block not found")
    db.delete(block)
    db.commit()


@router.post("/users/me/site/blocks/reorder", response_model=list[SiteBlockOut])
def reorder_my_site_blocks(
    payload: SiteBlockReorder,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> list[SiteBlock]:
    _require_agent_site(db, user)
    owned = {b.id: b for b in _blocks_for(db, user.organization_id, user.id)}
    pos = 1
    for bid in payload.ids:
        b = owned.get(bid)
        if b is not None:
            b.position = pos
            pos += 1
    db.commit()
    return _blocks_for(db, user.organization_id, user.id)


@router.get("/tenants/by-key/{key}/team", response_model=list[AgentSiteCard])
def get_tenant_team(key: str, db: Session = Depends(get_db)) -> list[AgentSiteCard]:
    """PUBLIC: agents in this brokerage who have published a personal site."""
    org = db.execute(
        select(Organization).where(
            or_(Organization.slug == key, Organization.custom_domain == key)
        )
    ).scalar_one_or_none()
    if org is None:
        return []
    users = db.execute(
        select(User).where(
            User.organization_id == org.id, User.site_slug.is_not(None)
        ).order_by(User.name)
    ).scalars().all()
    return [
        AgentSiteCard(
            slug=u.site_slug, name=u.name or u.email, title=u.title,
            has_photo=u.has_photo, user_id=u.id,
        )
        for u in users if u.site_slug
    ]


@router.get("/tenants/by-key/{key}/team/{slug}", response_model=AgentSiteOut | None)
def get_tenant_agent_site(key: str, slug: str, db: Session = Depends(get_db)) -> AgentSiteOut | None:
    """PUBLIC: an individual agent's site — profile header + visible blocks."""
    org = db.execute(
        select(Organization).where(
            or_(Organization.slug == key, Organization.custom_domain == key)
        )
    ).scalar_one_or_none()
    if org is None:
        return None
    u = db.execute(
        select(User).where(User.organization_id == org.id, User.site_slug == slug)
    ).scalar_one_or_none()
    if u is None:
        return None
    blocks = db.execute(
        select(SiteBlock)
        .where(SiteBlock.user_id == u.id, SiteBlock.visible.is_(True))
        .order_by(SiteBlock.position, SiteBlock.created_at)
    ).scalars().all()
    return AgentSiteOut(
        user_id=u.id, slug=slug, name=u.name or u.email, title=u.title,
        nmls_id=u.nmls_id, headline=u.site_headline, about=u.site_about,
        has_photo=u.has_photo, theme=u.theme,
        social_website=u.social_website, social_linkedin=u.social_linkedin,
        social_facebook=u.social_facebook, social_instagram=u.social_instagram,
        social_twitter=u.social_twitter,
        blocks=[SiteBlockOut.model_validate(b) for b in blocks],
        brokerage_name=org.name, brokerage_license=org.license_number, province=org.province,
    )


# --- Visual-builder pages (Puck documents) ---
def _starter_pages(db: Session, org_id: str, user_id: str | None) -> list[dict]:
    """The full personalized starter site (multi-page) for a new owner."""
    if user_id is None:
        org = db.get(Organization, org_id)
        return site_templates.brokerage_pages(org.name if org else "")
    u = db.get(User, user_id)
    return site_templates.agent_pages(u.name or u.email if u else "", u.title if u else None)


def _starter_template(db: Session, org_id: str, user_id: str | None) -> dict:
    """The home-page doc from the starter site (used to refill an empty home)."""
    for spec in _starter_pages(db, org_id, user_id):
        if spec["slug"] == "home":
            return spec["data"]
    return {"root": {}, "content": []}


def _get_or_make_page(db: Session, org_id: str, user_id: str | None) -> SitePage:
    page = db.execute(
        select(SitePage).where(
            SitePage.organization_id == org_id,
            SitePage.user_id == user_id,
            SitePage.slug == "home",
        )
    ).scalar_one_or_none()
    if page is None:
        # First materialization — provision the full starter set (home + about +
        # …) once. Later deletions stick because home now exists.
        site_provision.ensure_pages(db, org_id, user_id, _starter_pages(db, org_id, user_id))
        db.commit()
        page = db.execute(
            select(SitePage).where(
                SitePage.organization_id == org_id,
                SitePage.user_id == user_id,
                SitePage.slug == "home",
            )
        ).scalar_one()
    elif not page.data.get("content"):
        # Existing but empty — drop in the starter template so it's never blank.
        page.data = _starter_template(db, org_id, user_id)
        db.commit()
        db.refresh(page)
    return page


def _save_page(db: Session, page: SitePage, payload: SitePageSave) -> SitePage:
    page.data = payload.data
    if payload.title is not None:
        page.title = payload.title.strip() or None
    if payload.published is not None:
        page.published = payload.published
    db.commit()
    db.refresh(page)
    return page


def _page_slug(db: Session, org_id: str, user_id: str | None, title: str, given: str | None) -> str:
    raw = (given or title).lower()
    base = "-".join("".join(c if c.isalnum() else " " for c in raw).split()) or "page"
    if base == "home":
        base = "home-2"
    slug, n = base, 2
    while db.execute(
        select(SitePage).where(
            SitePage.organization_id == org_id, SitePage.user_id == user_id, SitePage.slug == slug,
        )
    ).scalar_one_or_none() is not None:
        slug = f"{base}-{n}"
        n += 1
    return slug


def _pages_for(db: Session, org_id: str, user_id: str | None) -> list[SitePage]:
    _get_or_make_page(db, org_id, user_id)  # ensure 'home' exists/seeded
    return list(db.execute(
        select(SitePage)
        .where(SitePage.organization_id == org_id, SitePage.user_id == user_id)
        .order_by((SitePage.slug != "home"), SitePage.created_at)  # home first
    ).scalars().all())


def _page_by_slug(db: Session, org_id: str, user_id: str | None, slug: str) -> SitePage:
    if slug == "home":
        return _get_or_make_page(db, org_id, user_id)
    page = db.execute(
        select(SitePage).where(
            SitePage.organization_id == org_id, SitePage.user_id == user_id, SitePage.slug == slug,
        )
    ).scalar_one_or_none()
    if page is None:
        raise HTTPException(status_code=404, detail="page not found")
    return page


def _create_page(db: Session, org_id: str, user_id: str | None, payload: SitePageCreate) -> SitePage:
    page = SitePage(
        organization_id=org_id, user_id=user_id,
        slug=_page_slug(db, org_id, user_id, payload.title, payload.slug),
        title=payload.title, data={"root": {}, "content": []}, published=True,
    )
    db.add(page)
    db.commit()
    db.refresh(page)
    return page


def _save_by_slug(db: Session, org_id: str, user_id: str | None, slug: str, payload: SitePageSave) -> SitePage:
    page = _page_by_slug(db, org_id, user_id, slug)
    return _save_page(db, page, payload)


def _delete_page(db: Session, org_id: str, user_id: str | None, page_id: str) -> None:
    page = db.get(SitePage, page_id)
    if page is None or page.organization_id != org_id or page.user_id != user_id:
        raise HTTPException(status_code=404, detail="page not found")
    if page.slug == "home":
        raise HTTPException(status_code=400, detail="the home page can't be deleted")
    db.delete(page)
    db.commit()


# Brokerage pages
@router.get("/orgs/{org_id}/site/pages", response_model=list[SitePageRow])
def list_site_pages(org_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[SitePage]:
    require_org(user, org_id)
    return _pages_for(db, org_id, None)


@router.post("/orgs/{org_id}/site/pages", response_model=SitePageOut, status_code=201)
def create_site_page(org_id: str, payload: SitePageCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> SitePage:
    require_org(user, org_id)
    return _create_page(db, org_id, None, payload)


@router.delete("/orgs/{org_id}/site/pages/{page_id}", status_code=204)
def delete_site_page(org_id: str, page_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> None:
    require_org(user, org_id)
    _delete_page(db, org_id, None, page_id)


@router.get("/orgs/{org_id}/site/page", response_model=SitePageOut)
def get_site_page(org_id: str, slug: str = "home", db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> SitePage:
    require_org(user, org_id)
    return _page_by_slug(db, org_id, None, slug)


@router.put("/orgs/{org_id}/site/page", response_model=SitePageOut)
def save_site_page(org_id: str, payload: SitePageSave, slug: str = "home", db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> SitePage:
    require_org(user, org_id)
    return _save_by_slug(db, org_id, None, slug, payload)


# Agent pages (gated by the agent-site policy)
@router.get("/users/me/site/pages", response_model=list[SitePageRow])
def list_my_site_pages(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[SitePage]:
    return _pages_for(db, user.organization_id, user.id)


@router.post("/users/me/site/pages", response_model=SitePageOut, status_code=201)
def create_my_site_page(payload: SitePageCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> SitePage:
    _require_agent_site(db, user)
    return _create_page(db, user.organization_id, user.id, payload)


@router.delete("/users/me/site/pages/{page_id}", status_code=204)
def delete_my_site_page(page_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> None:
    _require_agent_site(db, user)
    _delete_page(db, user.organization_id, user.id, page_id)


@router.get("/users/me/site/page", response_model=SitePageOut)
def get_my_site_page(slug: str = "home", db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> SitePage:
    return _page_by_slug(db, user.organization_id, user.id, slug)


@router.put("/users/me/site/page", response_model=SitePageOut)
def save_my_site_page(payload: SitePageSave, slug: str = "home", db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> SitePage:
    _require_agent_site(db, user)
    return _save_by_slug(db, user.organization_id, user.id, slug, payload)


def _org_by_key(db: Session, key: str) -> Organization | None:
    return db.execute(
        select(Organization).where(or_(Organization.slug == key, Organization.custom_domain == key))
    ).scalar_one_or_none()


def _published_page(db: Session, org_id: str, user_id: str | None, slug: str = "home") -> SitePage | None:
    page = db.execute(
        select(SitePage).where(
            SitePage.organization_id == org_id, SitePage.user_id == user_id,
            SitePage.slug == slug, SitePage.published.is_(True),
        )
    ).scalar_one_or_none()
    return page if (page and page.data.get("content")) else None


def _published_nav(db: Session, org_id: str, user_id: str | None) -> list[SitePage]:
    return list(db.execute(
        select(SitePage)
        .where(SitePage.organization_id == org_id, SitePage.user_id == user_id, SitePage.published.is_(True))
        .order_by((SitePage.slug != "home"), SitePage.created_at)
    ).scalars().all())


@router.get("/tenants/by-key/{key}/page", response_model=SitePageOut | None)
def get_tenant_page(key: str, db: Session = Depends(get_db)) -> SitePage | None:
    """PUBLIC: the brokerage's built home page (None => fall back to blocks)."""
    org = _org_by_key(db, key)
    return _published_page(db, org.id, None) if org else None


@router.get("/tenants/by-key/{key}/pages", response_model=list[SitePageRow])
def list_tenant_pages(key: str, db: Session = Depends(get_db)) -> list[SitePage]:
    """PUBLIC: published brokerage pages (for the site nav)."""
    org = _org_by_key(db, key)
    return _published_nav(db, org.id, None) if org else []


@router.get("/tenants/by-key/{key}/pages/{slug}", response_model=SitePageOut | None)
def get_tenant_page_by_slug(key: str, slug: str, db: Session = Depends(get_db)) -> SitePage | None:
    org = _org_by_key(db, key)
    return _published_page(db, org.id, None, slug) if org else None


@router.get("/tenants/by-key/{key}/team/{slug}/page", response_model=SitePageOut | None)
def get_tenant_agent_page(key: str, slug: str, db: Session = Depends(get_db)) -> SitePage | None:
    """PUBLIC: an agent's built home page (None => fall back to profile+blocks)."""
    org = _org_by_key(db, key)
    if org is None:
        return None
    agent = db.execute(
        select(User).where(User.organization_id == org.id, User.site_slug == slug)
    ).scalar_one_or_none()
    return _published_page(db, org.id, agent.id) if agent else None


@router.get("/tenants/by-key/{key}/team/{slug}/pages", response_model=list[SitePageRow])
def list_tenant_agent_pages(key: str, slug: str, db: Session = Depends(get_db)) -> list[SitePage]:
    org = _org_by_key(db, key)
    if org is None:
        return []
    agent = db.execute(
        select(User).where(User.organization_id == org.id, User.site_slug == slug)
    ).scalar_one_or_none()
    return _published_nav(db, org.id, agent.id) if agent else []


@router.get("/tenants/by-key/{key}/team/{slug}/pages/{page_slug}", response_model=SitePageOut | None)
def get_tenant_agent_page_by_slug(key: str, slug: str, page_slug: str, db: Session = Depends(get_db)) -> SitePage | None:
    org = _org_by_key(db, key)
    if org is None:
        return None
    agent = db.execute(
        select(User).where(User.organization_id == org.id, User.site_slug == slug)
    ).scalar_one_or_none()
    return _published_page(db, org.id, agent.id, page_slug) if agent else None


# --- Site image assets (for the builder: hero backgrounds, cards, carousel) ---
@router.post("/orgs/{org_id}/site/assets", response_model=SiteAssetOut, status_code=201)
async def upload_site_asset(
    org_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> SiteAssetOut:
    require_org(user, org_id)
    if (file.content_type or "") not in _LOGO_TYPES:
        raise HTTPException(status_code=422, detail="image files only (png, jpg, webp, svg, gif)")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=422, detail="empty file")
    if len(data) > MAX_LOGO_BYTES:
        raise HTTPException(status_code=413, detail="image too large (max 2 MB)")
    data, ctype = images.optimize(data, file.content_type)
    asset = SiteAsset(
        organization_id=org_id,
        key=storage.save_file(org_id, file.filename or "image", data),
        content_type=ctype,
    )
    db.add(asset)
    db.commit()
    db.refresh(asset)
    return SiteAssetOut(id=asset.id, url=f"{settings.web_base_url}/api/site-asset/{asset.id}")


@router.get("/site-assets/{asset_id}")
def get_site_asset(asset_id: str, db: Session = Depends(get_db)) -> Response:
    """PUBLIC: serve an uploaded site image by id."""
    asset = db.get(SiteAsset, asset_id)
    if asset is None:
        raise HTTPException(status_code=404, detail="not found")
    try:
        data = storage.read_file(asset.key)
    except Exception as err:
        raise HTTPException(status_code=404, detail="not found") from err
    return Response(
        content=data,
        media_type=asset.content_type or "image/png",
        headers={"Cache-Control": "public, max-age=3600"},
    )


# --- Blog posts (admin editor) ---
@router.get("/orgs/{org_id}/blog/posts", response_model=list[BlogPostRow])
def list_blog_posts(
    org_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[BlogPost]:
    require_org(user, org_id)
    return list(
        db.execute(
            select(BlogPost)
            .where(BlogPost.organization_id == org_id)
            .order_by(BlogPost.created_at.desc())
        ).scalars().all()
    )


@router.get("/orgs/{org_id}/blog/posts/{post_id}", response_model=BlogPostOut)
def get_blog_post(
    org_id: str,
    post_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> BlogPost:
    require_org(user, org_id)
    post = db.get(BlogPost, post_id)
    if post is None or post.organization_id != org_id:
        raise HTTPException(status_code=404, detail="post not found")
    return post


@router.post("/orgs/{org_id}/blog/posts", response_model=BlogPostOut, status_code=201)
def create_blog_post(
    org_id: str,
    payload: BlogPostCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> BlogPost:
    require_org(user, org_id)
    post = BlogPost(
        organization_id=org_id,
        title=payload.title,
        slug=_blog_slug(db, org_id, payload.title),
        excerpt=(payload.excerpt or "").strip() or None,
        body=payload.body or "",
        data=payload.data,
        published=payload.published,
        published_at=datetime.now(UTC) if payload.published else None,
    )
    db.add(post)
    db.commit()
    db.refresh(post)
    return post


@router.patch("/orgs/{org_id}/blog/posts/{post_id}", response_model=BlogPostOut)
def update_blog_post(
    org_id: str,
    post_id: str,
    payload: BlogPostUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> BlogPost:
    require_org(user, org_id)
    post = db.get(BlogPost, post_id)
    if post is None or post.organization_id != org_id:
        raise HTTPException(status_code=404, detail="post not found")
    data = payload.model_dump(exclude_unset=True)
    if "title" in data and (data["title"] or "").strip():
        post.title = data["title"].strip()
    if "excerpt" in data:
        post.excerpt = (data["excerpt"] or "").strip() or None
    if "body" in data:
        post.body = data["body"] or ""
    if "data" in data:
        post.data = data["data"]
    if "published" in data and data["published"] is not None:
        was = post.published
        post.published = bool(data["published"])
        if post.published and not was and post.published_at is None:
            post.published_at = datetime.now(UTC)
    db.commit()
    db.refresh(post)
    return post


@router.delete("/orgs/{org_id}/blog/posts/{post_id}", status_code=204)
def delete_blog_post(
    org_id: str,
    post_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    require_org(user, org_id)
    post = db.get(BlogPost, post_id)
    if post is None or post.organization_id != org_id:
        raise HTTPException(status_code=404, detail="post not found")
    db.delete(post)
    db.commit()


@router.patch("/orgs/{org_id}/site", response_model=SiteContent)
def update_site_content(
    org_id: str,
    payload: SiteContentUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Organization:
    """Edit the broker's public landing-page content."""
    require_org(user, org_id)
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="organization not found")
    data = payload.model_dump(exclude_unset=True)
    for field in ("site_headline", "site_subheadline", "site_about", "site_cta"):
        if field in data:
            value = data[field]
            setattr(org, field, value.strip() if isinstance(value, str) and value.strip() else None)
    db.commit()
    db.refresh(org)
    return org


_LOGO_TYPES = {"image/png", "image/jpeg", "image/webp", "image/svg+xml", "image/gif"}
MAX_LOGO_BYTES = 2 * 1024 * 1024


@router.post("/orgs/{org_id}/site/logo", response_model=SiteContent)
async def upload_site_logo(
    org_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Organization:
    """Upload the broker's public site logo/photo (image only)."""
    require_org(user, org_id)
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="organization not found")
    if (file.content_type or "") not in _LOGO_TYPES:
        raise HTTPException(status_code=422, detail="image files only (png, jpg, webp, svg)")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=422, detail="empty file")
    if len(data) > MAX_LOGO_BYTES:
        raise HTTPException(status_code=413, detail="image too large (max 2 MB)")
    data, ctype = images.optimize(data, file.content_type)
    if org.site_logo_key:
        storage.delete_file(org.site_logo_key)
    org.site_logo_key = storage.save_file(org_id, file.filename or "logo", data)
    org.site_logo_content_type = ctype
    db.commit()
    db.refresh(org)
    return org


@router.delete("/orgs/{org_id}/site/logo", status_code=204)
def delete_site_logo(
    org_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    require_org(user, org_id)
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="organization not found")
    if org.site_logo_key:
        storage.delete_file(org.site_logo_key)
        org.site_logo_key = None
        org.site_logo_content_type = None
        db.commit()


@router.get("/orgs/{org_id}/site/logo")
def get_site_logo(org_id: str, db: Session = Depends(get_db)) -> Response:
    """PUBLIC: serve the broker's site logo for their landing page."""
    org = db.get(Organization, org_id)
    if org is None or not org.site_logo_key:
        raise HTTPException(status_code=404, detail="no logo")
    try:
        data = storage.read_file(org.site_logo_key)
    except Exception as err:
        raise HTTPException(status_code=404, detail="no logo") from err
    return Response(
        content=data,
        media_type=org.site_logo_content_type or "image/png",
        headers={"Cache-Control": "public, max-age=300"},
    )


@router.post("/orgs/{org_id}/site/person-image", response_model=SiteContent)
async def upload_person_image(
    org_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Organization:
    """Upload the broker/agent headshot (shown on the site + in email signatures)."""
    require_org(user, org_id)
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="organization not found")
    if (file.content_type or "") not in _LOGO_TYPES:
        raise HTTPException(status_code=422, detail="image files only (png, jpg, webp)")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=422, detail="empty file")
    if len(data) > MAX_LOGO_BYTES:
        raise HTTPException(status_code=413, detail="image too large (max 2 MB)")
    data, ctype = images.optimize(data, file.content_type)
    if org.person_image_key:
        storage.delete_file(org.person_image_key)
    org.person_image_key = storage.save_file(org_id, file.filename or "person", data)
    org.person_image_content_type = ctype
    db.commit()
    db.refresh(org)
    return org


@router.delete("/orgs/{org_id}/site/person-image", status_code=204)
def delete_person_image(
    org_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    require_org(user, org_id)
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="organization not found")
    if org.person_image_key:
        storage.delete_file(org.person_image_key)
        org.person_image_key = None
        org.person_image_content_type = None
        db.commit()


@router.get("/orgs/{org_id}/site/person-image")
def get_person_image(org_id: str, db: Session = Depends(get_db)) -> Response:
    """PUBLIC: serve the broker's headshot."""
    org = db.get(Organization, org_id)
    if org is None or not org.person_image_key:
        raise HTTPException(status_code=404, detail="no image")
    try:
        data = storage.read_file(org.person_image_key)
    except Exception as err:
        raise HTTPException(status_code=404, detail="no image") from err
    return Response(
        content=data,
        media_type=org.person_image_content_type or "image/png",
        headers={"Cache-Control": "public, max-age=300"},
    )


def _agent_profile_out(user: User, org: Organization | None) -> AgentProfileOut:
    out = AgentProfileOut.model_validate(user)
    out.branding_enabled = bool(org and org.allow_agent_branding)
    return out


@router.get("/users/me/profile", response_model=AgentProfileOut)
def get_my_profile(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AgentProfileOut:
    """The signed-in agent's personal branding (signature, socials, headshot)."""
    org = db.get(Organization, user.organization_id)
    return _agent_profile_out(user, org)


@router.patch("/users/me/profile", response_model=AgentProfileOut)
def update_my_profile(
    payload: AgentProfileUpdate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AgentProfileOut:
    """Update the signed-in agent's own branding. Social/signature fields only
    take effect in emails when the brokerage permits agent branding."""
    data = payload.model_dump(exclude_unset=True)
    # site_slug is slugified + made unique within the brokerage (empty clears it).
    if "site_slug" in data:
        raw = (data.pop("site_slug") or "").strip().lower()
        if raw:
            base = "-".join("".join(c if c.isalnum() else " " for c in raw).split()) or "agent"
            slug, n = base, 2
            while db.execute(
                select(User).where(
                    User.organization_id == user.organization_id,
                    User.site_slug == slug, User.id != user.id,
                )
            ).scalar_one_or_none() is not None:
                slug = f"{base}-{n}"
                n += 1
            user.site_slug = slug
        else:
            user.site_slug = None
    # Agent's own custom domain — normalized + checked unique across orgs + agents.
    if "custom_domain" in data:
        dom = (data.pop("custom_domain") or "").strip().lower().removeprefix("https://").removeprefix("http://").rstrip("/")
        if dom:
            clash_u = db.execute(
                select(User).where(User.custom_domain == dom, User.id != user.id)
            ).scalar_one_or_none()
            clash_o = db.execute(
                select(Organization).where(Organization.custom_domain == dom)
            ).scalar_one_or_none()
            if clash_u is not None or clash_o is not None:
                raise HTTPException(status_code=409, detail="that domain is already in use")
            user.custom_domain = dom
        else:
            user.custom_domain = None
    for field, value in data.items():
        setattr(user, field, value)
    audit.record(
        db, org_id=user.organization_id, actor=user, request=request,
        action="profile.updated", entity_type="user", entity_id=user.id,
        summary="Updated personal branding profile",
    )
    db.commit()
    db.refresh(user)
    org = db.get(Organization, user.organization_id)
    return _agent_profile_out(user, org)


@router.post("/users/me/photo", response_model=AgentProfileOut)
async def upload_my_photo(
    request: Request,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AgentProfileOut:
    """Upload the agent's own headshot (shown in their email signature)."""
    if (file.content_type or "") not in _LOGO_TYPES:
        raise HTTPException(status_code=422, detail="image files only (png, jpg, webp)")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=422, detail="empty file")
    if len(data) > MAX_LOGO_BYTES:
        raise HTTPException(status_code=413, detail="image too large (max 2 MB)")
    data, ctype = images.optimize(data, file.content_type)
    if user.photo_key:
        storage.delete_file(user.photo_key)
    user.photo_key = storage.save_file(user.organization_id, file.filename or "photo", data)
    user.photo_content_type = ctype
    db.commit()
    db.refresh(user)
    org = db.get(Organization, user.organization_id)
    return _agent_profile_out(user, org)


@router.delete("/users/me/photo", status_code=204)
def delete_my_photo(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    if user.photo_key:
        storage.delete_file(user.photo_key)
        user.photo_key = None
        user.photo_content_type = None
        db.commit()


@router.get("/users/{user_id}/photo")
def get_agent_photo(user_id: str, db: Session = Depends(get_db)) -> Response:
    """PUBLIC: serve an agent's headshot (used in rendered email signatures)."""
    target = db.get(User, user_id)
    if target is None or not target.photo_key:
        raise HTTPException(status_code=404, detail="no image")
    try:
        data = storage.read_file(target.photo_key)
    except Exception as err:
        raise HTTPException(status_code=404, detail="no image") from err
    return Response(
        content=data,
        media_type=target.photo_content_type or "image/png",
        headers={"Cache-Control": "public, max-age=300"},
    )


def _availability_block_map(
    db: Session, org_id: str
) -> dict[date, list[tuple[int | None, int | None]]]:
    """Map each blocked date to its unavailability windows (whole-day => (None, None))."""
    out: dict[date, list[tuple[int | None, int | None]]] = {}
    for b in db.execute(
        select(AvailabilityBlock).where(AvailabilityBlock.organization_id == org_id)
    ).scalars().all():
        out.setdefault(b.day, []).append((b.start_minute, b.end_minute))
    return out


@router.get("/orgs/{org_id}/booking/slots", response_model=BookingSlots)
def booking_slots(
    org_id: str,
    db: Session = Depends(get_db),
) -> BookingSlots:
    """PUBLIC: free appointment slots for a broker's self-booking page, over the
    next month (6am–9pm, minus blocked days/timeslots and existing meetings)."""
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="organization not found")
    busy = [
        (m.start_at, m.end_at)
        for m in db.execute(
            select(Meeting).where(Meeting.organization_id == org_id)
        ).scalars().all()
    ]
    today_local = datetime.now(scheduling.tz(org.timezone)).date()
    slots = scheduling.available_slots(
        org.timezone,
        busy,
        days=scheduling.one_month_days(today_local),
        duration_minutes=org.slot_minutes,
        slot_minutes=org.slot_minutes,
        workdays=scheduling.parse_workdays(org.workdays),
        blocks=_availability_block_map(db, org_id),
    )
    return BookingSlots(timezone=org.timezone, slots=slots)


@router.post("/orgs/{org_id}/booking", response_model=BookingOut, status_code=201)
def book_appointment(
    org_id: str,
    payload: BookingRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> BookingOut:
    """PUBLIC: a visitor books a slot — creates/reuses a contact, a routed lead,
    and a meeting, and emails an .ics invite."""
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="organization not found")

    start = scheduling.to_utc(payload.start_at, org.timezone)
    end = start + timedelta(minutes=org.slot_minutes)
    if start <= datetime.now(UTC):
        raise HTTPException(status_code=422, detail="slot is in the past")

    # Slot must still be free (any owner).
    clash = db.execute(
        select(Meeting).where(
            Meeting.organization_id == org_id,
            Meeting.start_at < end,
            Meeting.end_at > start,
        )
    ).scalars().first()
    if clash is not None:
        raise HTTPException(status_code=409, detail="that time was just taken")

    agent_id = routing.pick_assignee(db, org_id)
    # Find-or-create the contact by email.
    first, _, last = payload.name.partition(" ")
    contact = db.execute(
        select(Contact).where(
            Contact.organization_id == org_id, Contact.email == payload.email
        )
    ).scalars().first()
    if contact is None:
        contact = Contact(
            organization_id=org_id,
            first_name=first or payload.name,
            last_name=last or None,
            email=payload.email,
            phone=payload.phone,
            owner_id=agent_id,
        )
        db.add(contact)
        db.flush()
        audit.record(
            db, org_id=org_id, actor=None, request=request,
            action="contact.created", entity_type="contact", entity_id=contact.id,
            summary=f"Contact created via public booking: {payload.name}",
        )
    db.add(
        Lead(
            organization_id=org_id,
            name=payload.name,
            email=payload.email,
            phone=payload.phone,
            source="booking",
            contact_id=contact.id,
            assignee_id=agent_id,
            co_name=payload.co_name,
            co_email=payload.co_email,
            co_phone=payload.co_phone,
        )
    )
    meeting = Meeting(
        organization_id=org_id,
        contact_id=contact.id,
        owner_id=agent_id,
        title=payload.title or f"Consultation with {payload.name}",
        start_at=start,
        end_at=end,
    )
    db.add(meeting)
    db.commit()
    db.refresh(meeting)
    _send_ics_invite(payload.email, meeting)
    return BookingOut(meeting_id=meeting.id, start_at=meeting.start_at)


@router.get("/orgs/{org_id}/calendar.ics")
def calendar_ics(
    org_id: str,
    token: str,
    db: Session = Depends(get_db),
) -> Response:
    """Public (token-gated) ICS feed — no bearer auth so calendar apps can subscribe."""
    org = db.get(Organization, org_id)
    if org is None or not token or token != org.ics_token:
        raise HTTPException(status_code=404, detail="calendar not found")
    meetings = db.execute(
        select(Meeting).where(Meeting.organization_id == org_id).order_by(Meeting.start_at)
    ).scalars().all()
    events = [
        ics.IcsEvent(
            uid=f"{m.id}@mortgagepine",
            summary=m.title,
            start=m.start_at,
            end=m.end_at,
            location=m.location,
            description=m.notes,
        )
        for m in meetings
    ]
    body = ics.build_calendar(events, name=f"{org.name} — MortgagePine")
    return Response(
        content=body,
        media_type="text/calendar",
        headers={"Content-Disposition": 'inline; filename="mortgagepine.ics"'},
    )


@router.get("/rsvp/{token}", response_model=RsvpOut)
def rsvp(
    token: str,
    response: str = "accept",
    db: Session = Depends(get_db),
) -> RsvpOut:
    """PUBLIC: an attendee accepts or declines via the link in their invite email."""
    attendee = db.execute(
        select(MeetingAttendee).where(MeetingAttendee.token == token)
    ).scalars().first()
    if attendee is None:
        raise HTTPException(status_code=404, detail="invitation not found")
    status = RsvpStatus.ACCEPTED if response.lower() == "accept" else RsvpStatus.DECLINED
    attendee.status = status
    attendee.responded_at = datetime.now(UTC)
    meeting = db.get(Meeting, attendee.meeting_id)
    if meeting is not None:
        db.add(
            Activity(
                organization_id=meeting.organization_id,
                contact_id=meeting.contact_id,
                type=ActivityType.MEETING,
                body=f"{attendee.email} {status.value.lower()} the invite to {meeting.title}",
            )
        )
    db.commit()
    return RsvpOut(
        meeting_title=meeting.title if meeting else "",
        start_at=meeting.start_at if meeting else datetime.now(UTC),
        status=status.value,
    )


@router.get("/segments")
def list_segments() -> dict:
    """The catalog of mortgage product segments (residential/commercial/farm/…),
    each with its headline qualifying rules. Public — powers deal-type pickers."""
    return {"categories": segments.CATEGORIES, "segments": segments.all_segments()}


@router.post("/qualify")
def qualify_estimate(data: QualificationInput) -> dict:
    """Deterministic pre-qualification ESTIMATE (Phase 5). Not a lender approval."""
    return qualify(data).__dict__


# --- Public calculator tools (Phase 2). Pure math, no auth — the same engines
# power the public broker site and the in-app tools. ---
@router.post("/calc/payment")
def calc_payment(data: calculators.PaymentIn) -> dict:
    """Periodic mortgage payment (Canadian semi-annual compounding)."""
    if data.principal <= 0 or data.amortization_years <= 0:
        raise HTTPException(status_code=422, detail="principal and amortization must be positive")
    try:
        return dataclasses.asdict(
            calculators.payment(
                data.principal, data.annual_rate, data.amortization_years, data.frequency
            )
        )
    except ValueError as err:
        raise HTTPException(status_code=422, detail=str(err)) from err


@router.post("/calc/amortization")
def calc_amortization(data: calculators.AmortizationIn) -> dict:
    """Amortization schedule (yearly), optionally with a recurring extra payment."""
    if data.principal <= 0 or data.amortization_years <= 0:
        raise HTTPException(status_code=422, detail="principal and amortization must be positive")
    try:
        return dataclasses.asdict(
            calculators.amortization(
                data.principal, data.annual_rate, data.amortization_years,
                data.frequency, max(0.0, data.extra_payment),
            )
        )
    except ValueError as err:
        raise HTTPException(status_code=422, detail=str(err)) from err


@router.post("/calc/prepayment-penalty")
def calc_prepayment_penalty(data: calculators.PrepaymentPenaltyIn) -> dict:
    """Estimate the penalty to break a closed mortgage early (3-month vs IRD)."""
    if data.balance <= 0 or data.months_remaining <= 0:
        raise HTTPException(status_code=422, detail="balance and months remaining must be positive")
    return dataclasses.asdict(
        calculators.prepayment_penalty(
            data.balance, data.annual_rate, data.months_remaining,
            data.rate_type, data.comparison_rate,
        )
    )


@router.post("/calc/dscr")
def calc_dscr(data: calculators.DscrIn) -> dict:
    """Commercial DSCR sizing — max loan at a min coverage ratio (and the DSCR of
    a given loan). Used by commercial/multi-residential segments."""
    if data.noi <= 0 or data.amortization_years <= 0 or data.min_dscr <= 0:
        raise HTTPException(status_code=422, detail="NOI, amortization and min DSCR must be positive")
    return dataclasses.asdict(calculators.dscr(data))


@router.post("/calc/ltv")
def calc_ltv(data: calculators.LtvIn) -> dict:
    """Equity/LTV sizing — max loan from property value (private, bridge, land,
    HELOC, reverse)."""
    if data.property_value <= 0 or not (0 < data.max_ltv <= 1):
        raise HTTPException(status_code=422, detail="property value > 0 and 0 < max LTV <= 1")
    return dataclasses.asdict(calculators.max_loan_by_ltv(data))


@router.post("/calc/refinance")
def calc_refinance(data: calculators.RefinanceIn) -> dict:
    """Compare a refinance (new rate/amortization + optional equity take-out) with
    the current mortgage, netting penalty + costs and the break-even."""
    if data.balance <= 0 or data.remaining_amortization_years <= 0 or data.new_amortization_years <= 0:
        raise HTTPException(status_code=422, detail="balance and amortizations must be positive")
    try:
        return dataclasses.asdict(calculators.refinance(data))
    except ValueError as err:
        raise HTTPException(status_code=422, detail=str(err)) from err


@router.post("/calc/renewal")
def calc_renewal(data: calculators.RenewalIn) -> dict:
    """Compare a renewal offer with switching to a better rate over the next term."""
    if data.balance <= 0 or data.remaining_amortization_years <= 0 or data.term_years <= 0:
        raise HTTPException(status_code=422, detail="balance, amortization and term must be positive")
    try:
        return dataclasses.asdict(calculators.renewal(data))
    except ValueError as err:
        raise HTTPException(status_code=422, detail=str(err)) from err


@router.post("/calc/bridge")
def calc_bridge(data: calculators.BridgeIn) -> dict:
    """Cost of short-term bridge financing (daily interest + admin fee)."""
    if data.amount <= 0 or data.days <= 0:
        raise HTTPException(status_code=422, detail="amount and days must be positive")
    return dataclasses.asdict(calculators.bridge_cost(data))


@router.post("/calc/rental-cashflow")
def calc_rental_cashflow(data: calculators.RentalCashflowIn) -> dict:
    """Rental cash flow, cap rate and cash-on-cash return for an investment property."""
    if data.purchase_price <= 0:
        raise HTTPException(status_code=422, detail="purchase price must be positive")
    return dataclasses.asdict(calculators.rental_cashflow(data))


@router.post("/calc/rent-vs-buy")
def calc_rent_vs_buy(data: calculators.RentVsBuyIn) -> dict:
    """Net-worth comparison of renting vs buying over a horizon."""
    if data.home_price <= 0 or data.horizon_years <= 0:
        raise HTTPException(status_code=422, detail="home price and horizon must be positive")
    return dataclasses.asdict(calculators.rent_vs_buy(data))


@router.post("/calc/gst-hst-rebate")
def calc_gst_hst_rebate(data: GstRebateIn) -> dict:
    """GST/HST New Housing Rebate estimate (federal 36% + 2025 first-time-buyer
    GST rebate + Ontario/NS/QC provincial rebates) and net tax after rebates."""
    if data.price <= 0:
        raise HTTPException(status_code=422, detail="price must be positive")
    return qualification.gst_hst_rebate(data.price, data.province, data.first_time_buyer)


@router.post("/calc/closing-costs")
def calc_closing_costs(data: ClosingCostsIn) -> dict:
    """Cash-to-close estimate: down payment + LTT + CMHC premium PST + fees."""
    if data.price <= 0 or data.down_payment < 0:
        raise HTTPException(status_code=422, detail="price must be positive, down payment >= 0")
    return qualification.estimate_closing(
        data.price, data.down_payment, data.province,
        data.first_time_buyer, data.toronto, data.amortization_years,
    )


@router.post("/calc/land-transfer-tax")
def calc_land_transfer_tax(data: LandTransferIn) -> dict:
    """Land-transfer tax + first-time-buyer rebate for a purchase price."""
    if data.price <= 0:
        raise HTTPException(status_code=422, detail="price must be positive")
    gross, rebate, net = qualification.compute_ltt(
        data.price, data.province or "OTHER", data.first_time_buyer, data.toronto
    )
    return {
        "province": (data.province or "OTHER").upper(),
        "price": round(data.price, 2),
        "gross_ltt": gross,
        "rebate": rebate,
        "net_ltt": net,
    }
