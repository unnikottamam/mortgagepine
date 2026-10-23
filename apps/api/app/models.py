from __future__ import annotations

import enum
from datetime import date, datetime
from decimal import Decimal
from uuid import uuid4

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy import (
    Enum as SAEnum,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.db.mixins import AuditMixin


def _id() -> str:
    return uuid4().hex


class Role(str, enum.Enum):
    OWNER = "OWNER"
    ADMIN = "ADMIN"
    AGENT = "AGENT"


class LeadStatus(str, enum.Enum):
    NEW = "NEW"
    CONTACTED = "CONTACTED"
    QUALIFIED = "QUALIFIED"
    CONVERTED = "CONVERTED"
    LOST = "LOST"


class DealStage(str, enum.Enum):
    INQUIRY = "INQUIRY"
    PRE_QUAL = "PRE_QUAL"
    PRE_APPROVAL = "PRE_APPROVAL"
    APPLICATION = "APPLICATION"
    PROCESSING = "PROCESSING"
    UNDERWRITING = "UNDERWRITING"
    CONDITIONAL_APPROVAL = "CONDITIONAL_APPROVAL"
    CLEAR_TO_CLOSE = "CLEAR_TO_CLOSE"
    FUNDED = "FUNDED"
    POST_CLOSE = "POST_CLOSE"
    LOST = "LOST"


class ActivityType(str, enum.Enum):
    NOTE = "NOTE"
    CALL = "CALL"
    EMAIL = "EMAIL"
    SMS = "SMS"
    MEETING = "MEETING"
    STAGE_CHANGE = "STAGE_CHANGE"


class Organization(AuditMixin, Base):
    __tablename__ = "organizations"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    name: Mapped[str] = mapped_column(String)
    slug: Mapped[str] = mapped_column(String, unique=True, index=True)
    custom_domain: Mapped[str | None] = mapped_column(String, unique=True, nullable=True)
    ics_token: Mapped[str] = mapped_column(String, default=_id)  # for the calendar feed URL
    webhook_token: Mapped[str] = mapped_column(String, default=_id)  # gates inbound lead webhooks
    timezone: Mapped[str] = mapped_column(String, default="America/Toronto")  # IANA tz
    # Calendar / booking settings
    work_start_hour: Mapped[int] = mapped_column(default=9)
    work_end_hour: Mapped[int] = mapped_column(default=17)
    slot_minutes: Mapped[int] = mapped_column(default=30)
    workdays: Mapped[str] = mapped_column(String, default="0,1,2,3,4")  # 0=Mon
    reminder_lead_minutes: Mapped[int] = mapped_column(default=60)
    # Default finder's-fee / commission rate as a fraction of the funded loan
    # amount (0.0100 = 1%). Per-deal overrides live on Deal.commission_rate.
    commission_rate: Mapped[Decimal] = mapped_column(
        Numeric(6, 4), default=Decimal("0.01"), server_default="0.01"
    )
    # Editable public-site (landing page) content; None => sensible defaults.
    site_headline: Mapped[str | None] = mapped_column(String, nullable=True)
    site_subheadline: Mapped[str | None] = mapped_column(Text, nullable=True)
    site_about: Mapped[str | None] = mapped_column(Text, nullable=True)
    site_cta: Mapped[str | None] = mapped_column(String, nullable=True)  # button label
    site_logo_key: Mapped[str | None] = mapped_column(String, nullable=True)  # storage key
    site_logo_content_type: Mapped[str | None] = mapped_column(String, nullable=True)
    # The broker/agent headshot — shown on the public site and in email signatures.
    person_image_key: Mapped[str | None] = mapped_column(String, nullable=True)
    person_image_content_type: Mapped[str | None] = mapped_column(String, nullable=True)
    # Default email signature (may contain {{merge_fields}}); appended to emails
    # via the {{signature}} placeholder. None => a sensible built-in default.
    email_signature: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Social / web links, usable as merge fields ({{website}}, {{linkedin}}, …).
    social_website: Mapped[str | None] = mapped_column(String, nullable=True)
    social_linkedin: Mapped[str | None] = mapped_column(String, nullable=True)
    social_facebook: Mapped[str | None] = mapped_column(String, nullable=True)
    social_instagram: Mapped[str | None] = mapped_column(String, nullable=True)
    social_twitter: Mapped[str | None] = mapped_column(String, nullable=True)
    # Brokerage regulatory identity (Canada: advertising must disclose the
    # authorized brokerage name + licence number — e.g. FSRA/BCFSA/RECA rules).
    legal_name: Mapped[str | None] = mapped_column(String, nullable=True)  # authorized name
    license_number: Mapped[str | None] = mapped_column(String, nullable=True)
    province: Mapped[str | None] = mapped_column(String, nullable=True)  # home province
    # Brokerage policy: may individual agents use their own website/social/
    # signature branding, or is branding brokerage-controlled? Admins set this.
    allow_agent_branding: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="true"
    )
    # Agent data-visibility policy: "own" => agents see only the leads/clients/
    # deals they own; "org" => every member sees the whole brokerage's book.
    # Owners/admins always see everything either way (regulatory supervision duty
    # — FSRA/BCFSA/RECA/AMF), so this only governs non-admin agents.
    agent_data_scope: Mapped[str] = mapped_column(
        String, default="own", server_default="own"
    )
    # Per-site visual design for the brokerage public site (see User.theme).
    theme: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    users: Mapped[list[User]] = relationship(
        back_populates="organization", foreign_keys="User.organization_id"
    )

    @property
    def has_logo(self) -> bool:
        return bool(self.site_logo_key)

    @property
    def has_person_image(self) -> bool:
        return bool(self.person_image_key)


class AvailabilityBlock(AuditMixin, Base):
    """A block of unavailability on a specific date (day off / busy window).

    Layered on top of the recurring weekly schedule (workdays): the public
    booking page drops these from its 6am–9pm slot grid. A whole-day block has
    start_minute/end_minute NULL; a timeslot block sets both (minutes from
    midnight, e.g. 360 = 6:00am). Multiple blocks per day are allowed.
    """

    __tablename__ = "availability_blocks"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    day: Mapped[date] = mapped_column(Date, index=True)
    # NULL/NULL => the whole day is blocked. Otherwise the [start, end) window.
    start_minute: Mapped[int | None] = mapped_column(nullable=True)
    end_minute: Mapped[int | None] = mapped_column(nullable=True)
    note: Mapped[str | None] = mapped_column(String, nullable=True)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )

    @property
    def is_full_day(self) -> bool:
        return self.start_minute is None or self.end_minute is None


class User(AuditMixin, Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    email: Mapped[str] = mapped_column(String, unique=True, index=True)
    name: Mapped[str | None] = mapped_column(String, nullable=True)
    password_hash: Mapped[str | None] = mapped_column(String, nullable=True)
    role: Mapped[Role] = mapped_column(SAEnum(Role), default=Role.AGENT)
    nmls_id: Mapped[str | None] = mapped_column(String, nullable=True)
    # Platform operator (MortgagePine staff) — a cross-tenant role for support,
    # provisioning and billing. Lives on a separate plane from brokerage roles
    # (OWNER/ADMIN/AGENT) and is never assignable through a tenant's own UI.
    is_platform_admin: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false"
    )
    # Personal branding — used in this agent's emails when the brokerage allows
    # it (org.allow_agent_branding), otherwise the brokerage's branding is used.
    title: Mapped[str | None] = mapped_column(String, nullable=True)  # e.g. "Mortgage Agent"
    signature: Mapped[str | None] = mapped_column(Text, nullable=True)
    social_website: Mapped[str | None] = mapped_column(String, nullable=True)
    social_linkedin: Mapped[str | None] = mapped_column(String, nullable=True)
    social_facebook: Mapped[str | None] = mapped_column(String, nullable=True)
    social_instagram: Mapped[str | None] = mapped_column(String, nullable=True)
    social_twitter: Mapped[str | None] = mapped_column(String, nullable=True)
    photo_key: Mapped[str | None] = mapped_column(String, nullable=True)
    photo_content_type: Mapped[str | None] = mapped_column(String, nullable=True)
    # Individual agent public site (under the brokerage domain at /team/<slug>).
    site_slug: Mapped[str | None] = mapped_column(String, nullable=True, index=True)
    # Agent's own custom domain (e.g. "janesmith.ca") pointing at their site.
    custom_domain: Mapped[str | None] = mapped_column(String, unique=True, nullable=True)
    site_headline: Mapped[str | None] = mapped_column(String, nullable=True)
    site_about: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Per-site visual design (accent colour, layout style, …) — JSON so each
    # brokerage/agent site can look different without a schema change.
    theme: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    @property
    def has_photo(self) -> bool:
        return bool(self.photo_key)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    organization: Mapped[Organization] = relationship(
        back_populates="users", foreign_keys="User.organization_id"
    )


class Lead(AuditMixin, Base):
    __tablename__ = "leads"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    name: Mapped[str | None] = mapped_column(String, nullable=True)
    email: Mapped[str | None] = mapped_column(String, nullable=True)
    phone: Mapped[str | None] = mapped_column(String, nullable=True)
    source: Mapped[str | None] = mapped_column(String, nullable=True)
    message: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[LeadStatus] = mapped_column(SAEnum(LeadStatus), default=LeadStatus.NEW)
    # Optional co-applicant captured on the public form ("applying with someone").
    co_name: Mapped[str | None] = mapped_column(String, nullable=True)
    co_email: Mapped[str | None] = mapped_column(String, nullable=True)
    co_phone: Mapped[str | None] = mapped_column(String, nullable=True)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    contact_id: Mapped[str | None] = mapped_column(
        ForeignKey("contacts.id"), nullable=True
    )
    assignee_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)


class LeadApplicant(AuditMixin, Base):
    """An additional person on a lead ("applying with someone") — co-applicants
    captured before conversion. The primary applicant is the Lead's own fields;
    these become CO_BORROWER contacts + DealApplicants when the lead converts.
    """

    __tablename__ = "lead_applicants"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    name: Mapped[str] = mapped_column(String)
    email: Mapped[str | None] = mapped_column(String, nullable=True)
    phone: Mapped[str | None] = mapped_column(String, nullable=True)
    order: Mapped[int] = mapped_column(default=1)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    lead_id: Mapped[str] = mapped_column(ForeignKey("leads.id", ondelete="CASCADE"), index=True)


class Contact(AuditMixin, Base):
    __tablename__ = "contacts"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    first_name: Mapped[str] = mapped_column(String)
    last_name: Mapped[str | None] = mapped_column(String, nullable=True)
    email: Mapped[str | None] = mapped_column(String, nullable=True)
    phone: Mapped[str | None] = mapped_column(String, nullable=True)
    address: Mapped[str | None] = mapped_column(String, nullable=True)
    # Opaque token for the client's self-service portal (status + document upload).
    portal_token: Mapped[str] = mapped_column(String, default=_id, index=True)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    owner_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)


class Deal(AuditMixin, Base):
    __tablename__ = "deals"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    stage: Mapped[DealStage] = mapped_column(SAEnum(DealStage), default=DealStage.INQUIRY)
    loan_amount: Mapped[Decimal | None] = mapped_column(Numeric(14, 2), nullable=True)
    interest_rate: Mapped[Decimal | None] = mapped_column(Numeric(6, 4), nullable=True)
    # Per-deal commission rate override (fraction). None => use the org default.
    commission_rate: Mapped[Decimal | None] = mapped_column(Numeric(6, 4), nullable=True)
    product: Mapped[str | None] = mapped_column(String, nullable=True)
    # Mortgage segment/product type (see services/segments.py), e.g.
    # "residential_purchase_insured", "commercial_multi_residential", "agricultural_farm".
    segment: Mapped[str | None] = mapped_column(String, nullable=True)
    lender: Mapped[str | None] = mapped_column(String, nullable=True)
    closing_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Mortgage term maturity — drives the rate-review / renewal nudge.
    renewal_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    # When the renewal nudge was last sent (guards against repeats per term).
    renewal_nudged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    # Primary applicant (back-compat pointer); the full set lives in DealApplicant.
    contact_id: Mapped[str] = mapped_column(ForeignKey("contacts.id", ondelete="CASCADE"))
    # Owning agent — drives agent-level visibility (see Organization.agent_data_scope).
    owner_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)


class ApplicantRole(str, enum.Enum):
    PRIMARY = "PRIMARY"
    CO_BORROWER = "CO_BORROWER"
    GUARANTOR = "GUARANTOR"  # supports income but isn't a borrower on title


class DealApplicant(AuditMixin, Base):
    """A person (Contact) on a mortgage application (Deal), with their role.

    A deal has one PRIMARY plus any number of CO_BORROWER / GUARANTOR applicants.
    """

    __tablename__ = "deal_applicants"
    __table_args__ = (UniqueConstraint("deal_id", "contact_id", name="uq_deal_contact"),)

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    role: Mapped[ApplicantRole] = mapped_column(
        SAEnum(ApplicantRole), default=ApplicantRole.CO_BORROWER
    )
    order: Mapped[int] = mapped_column(default=0)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    deal_id: Mapped[str] = mapped_column(ForeignKey("deals.id", ondelete="CASCADE"), index=True)
    contact_id: Mapped[str] = mapped_column(
        ForeignKey("contacts.id", ondelete="CASCADE"), index=True
    )


class Activity(AuditMixin, Base):
    __tablename__ = "activities"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    type: Mapped[ActivityType] = mapped_column(SAEnum(ActivityType), default=ActivityType.NOTE)
    body: Mapped[str] = mapped_column(Text)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    contact_id: Mapped[str] = mapped_column(ForeignKey("contacts.id", ondelete="CASCADE"))


class AuditLog(Base):
    """Immutable, org-scoped record of who did what (compliance trail).

    Summaries are human-readable and must never contain sensitive values
    (SSNs, bank/credit data) — see the Compliance section in PLAN.md.
    """

    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    action: Mapped[str] = mapped_column(String, index=True)  # e.g. "deal.stage_changed"
    entity_type: Mapped[str | None] = mapped_column(String, nullable=True)  # "deal", "lead", …
    entity_id: Mapped[str | None] = mapped_column(String, nullable=True)
    summary: Mapped[str] = mapped_column(Text)
    ip: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    # Denormalized actor email so the trail survives the user being deleted.
    actor_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    actor_email: Mapped[str | None] = mapped_column(String, nullable=True)


class OutboxEvent(AuditMixin, Base):
    """Transactional outbox for the Kafka event backbone (see docs/kafka.md).

    Writers insert a row in the SAME transaction as their state change, so the
    event can never be lost by a crash between commit and publish. A relay
    (`events.relay`, Celery beat) publishes unpublished rows to Kafka and stamps
    `published_at`. The row id is used as the event_id for consumer idempotency.
    Payload carries ids/references only — never raw PII.
    """

    __tablename__ = "outbox_events"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    event_type: Mapped[str] = mapped_column(String, index=True)  # e.g. "lead.created"
    key: Mapped[str] = mapped_column(String)  # Kafka message key (per-tenant ordering)
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    published_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    attempts: Mapped[int] = mapped_column(default=0)
    last_error: Mapped[str | None] = mapped_column(Text, nullable=True)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )


class OrgOption(AuditMixin, Base):
    """A brokerage-managed pick-list value, keyed by `kind` (e.g. "deal_product").

    A generic home for the small option lists brokerages tailor — agents pick
    from them, admins edit them in Settings. Seeded with sensible defaults per
    kind; unique per (org, kind, name). The owning record stores the chosen value
    as free text, so removing an option never breaks history.
    """

    __tablename__ = "org_options"
    __table_args__ = (
        UniqueConstraint("organization_id", "kind", "name", name="uq_org_option"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    kind: Mapped[str] = mapped_column(String, index=True)  # e.g. "deal_product"
    name: Mapped[str] = mapped_column(String)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )


class Lender(AuditMixin, Base):
    """A lender the brokerage works with, offered as an option when agents set a
    deal's lender. Org-scoped; seeded with Canadian defaults, editable in
    Settings. Deals store the lender as free text, so removing one never breaks
    historical deals."""

    __tablename__ = "lenders"
    __table_args__ = (UniqueConstraint("organization_id", "name", name="uq_lender_org_name"),)

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    name: Mapped[str] = mapped_column(String)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )


class Task(AuditMixin, Base):
    __tablename__ = "tasks"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    title: Mapped[str] = mapped_column(String)
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    done: Mapped[bool] = mapped_column(Boolean, default=False)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    contact_id: Mapped[str | None] = mapped_column(ForeignKey("contacts.id"), nullable=True)
    assignee_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)


class LandingPage(AuditMixin, Base):
    __tablename__ = "landing_pages"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    slug: Mapped[str] = mapped_column(String)
    title: Mapped[str] = mapped_column(String)
    published: Mapped[bool] = mapped_column(Boolean, default=False)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )


class SiteBlock(AuditMixin, Base):
    """A reorderable content section on a broker's public site (hero, about,
    services, testimonials, FAQ, CTA). `kind` selects the renderer; `data` holds
    the kind-specific fields (JSON). Edited in-app; served to the public site."""

    __tablename__ = "site_blocks"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    kind: Mapped[str] = mapped_column(String)  # hero | about | services | testimonials | faq | cta
    position: Mapped[int] = mapped_column(default=0, index=True)
    visible: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    data: Mapped[dict] = mapped_column(JSON, default=dict)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    # NULL => a brokerage-site block; set => an individual agent's site block.
    user_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )


class BlogPost(AuditMixin, Base):
    """A post on a broker's public site. Slug is unique per organization."""

    __tablename__ = "blog_posts"
    __table_args__ = (UniqueConstraint("organization_id", "slug", name="uq_blog_org_slug"),)

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    title: Mapped[str] = mapped_column(String)
    slug: Mapped[str] = mapped_column(String, index=True)
    excerpt: Mapped[str | None] = mapped_column(Text, nullable=True)
    body: Mapped[str] = mapped_column(Text, default="")
    # Optional visual-builder document (Puck Data). When set and non-empty the
    # public post renders from blocks; otherwise it falls back to `body`.
    data: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    published: Mapped[bool] = mapped_column(Boolean, default=False)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )


class SitePage(AuditMixin, Base):
    """A visual-builder page (Puck document stored as JSON) for a brokerage site
    (user_id NULL) or an individual agent site (user_id set). One row per page;
    `data` is the Puck `Data` object. v1 uses a single 'home' page per owner."""

    __tablename__ = "site_pages"
    __table_args__ = (
        UniqueConstraint("organization_id", "user_id", "slug", name="uq_site_page_owner_slug"),
    )

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    slug: Mapped[str] = mapped_column(String, default="home")
    title: Mapped[str | None] = mapped_column(String, nullable=True)
    data: Mapped[dict] = mapped_column(JSON, default=dict)  # Puck Data (content/root/zones)
    published: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    user_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )


class SiteAsset(AuditMixin, Base):
    """An uploaded image used in a brokerage/agent site (hero backgrounds, card
    images, carousel slides). Served publicly by id; the stored key points at R2
    (or the local-dev filesystem)."""

    __tablename__ = "site_assets"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    key: Mapped[str] = mapped_column(String)  # storage key
    content_type: Mapped[str | None] = mapped_column(String, nullable=True)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )


class Meeting(AuditMixin, Base):
    """A scheduled appointment with a contact. Times are floating local wall-clock;
    exported via the iCalendar (ICS) standard — calendar-provider agnostic."""

    __tablename__ = "meetings"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    title: Mapped[str] = mapped_column(String)
    start_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))  # stored UTC
    end_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    location: Mapped[str | None] = mapped_column(String, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    reminder_sent_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # second reminder (e.g. 24h before) tracked separately from the near one above
    reminder2_sent_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    series_id: Mapped[str | None] = mapped_column(String, nullable=True, index=True)  # recurring group

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    contact_id: Mapped[str] = mapped_column(ForeignKey("contacts.id", ondelete="CASCADE"))
    owner_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)

    attendees: Mapped[list[MeetingAttendee]] = relationship(
        back_populates="meeting", cascade="all, delete-orphan"
    )


class RsvpStatus(str, enum.Enum):
    PENDING = "PENDING"
    ACCEPTED = "ACCEPTED"
    DECLINED = "DECLINED"


class MeetingAttendee(AuditMixin, Base):
    """An invited guest on a meeting. Each has an opaque token for public RSVP."""

    __tablename__ = "meeting_attendees"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    name: Mapped[str | None] = mapped_column(String, nullable=True)
    email: Mapped[str] = mapped_column(String)
    status: Mapped[RsvpStatus] = mapped_column(
        SAEnum(RsvpStatus, name="rsvpstatus"), default=RsvpStatus.PENDING
    )
    token: Mapped[str] = mapped_column(String, default=_id, index=True)
    responded_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    meeting_id: Mapped[str] = mapped_column(
        ForeignKey("meetings.id", ondelete="CASCADE"), index=True
    )
    meeting: Mapped[Meeting] = relationship(back_populates="attendees")


class DocumentType(str, enum.Enum):
    PAYSTUB = "PAYSTUB"
    T4 = "T4"
    NOA = "NOA"  # Notice of Assessment
    BANK_STATEMENT = "BANK_STATEMENT"
    ID = "ID"
    OTHER = "OTHER"


class DocumentStatus(str, enum.Enum):
    PENDING = "PENDING"  # uploaded; awaiting extraction / manual entry
    EXTRACTED = "EXTRACTED"  # AI produced draft fields; awaiting agent review
    CONFIRMED = "CONFIRMED"  # agent reviewed/corrected — safe to use
    FAILED = "FAILED"  # extraction errored


class Document(AuditMixin, Base):
    """An uploaded client document (paystub, T4, etc.) with AI-extracted fields.

    Extracted values are a DRAFT until an agent confirms them (human in the loop,
    PLAN.md §11). Do not log `extracted` contents (PII).
    """

    __tablename__ = "documents"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    doc_type: Mapped[DocumentType] = mapped_column(SAEnum(DocumentType), default=DocumentType.OTHER)
    # Optional human label (e.g. "Property tax bill") — richer than the enum,
    # and the free-text name for an "Other" document. Falls back to the type.
    name: Mapped[str | None] = mapped_column(String, nullable=True)
    filename: Mapped[str] = mapped_column(String)
    content_type: Mapped[str | None] = mapped_column(String, nullable=True)
    storage_key: Mapped[str] = mapped_column(String)
    status: Mapped[DocumentStatus] = mapped_column(
        SAEnum(DocumentStatus), default=DocumentStatus.PENDING
    )
    extracted: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Soft delete: set when a document is superseded (replaced) or removed. The
    # file + row are purged permanently ~10 days later; meanwhile the agent can
    # still see the older version.
    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    contact_id: Mapped[str] = mapped_column(ForeignKey("contacts.id", ondelete="CASCADE"))
    confirmed_by: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)


class ChecklistItem(AuditMixin, Base):
    """A required document on a deal (the client's document checklist).

    The item's live status is derived from its linked `Document` (if any):
    MISSING → no document; UPLOADED → present but not yet confirmed;
    CONFIRMED → the agent has confirmed the document's extracted fields.
    """

    __tablename__ = "checklist_items"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    label: Mapped[str] = mapped_column(String)  # e.g. "2024 T4"
    doc_type: Mapped[DocumentType] = mapped_column(
        SAEnum(DocumentType), default=DocumentType.OTHER
    )
    required: Mapped[bool] = mapped_column(Boolean, default=True)
    # Which applicant this document is for. Legacy free-text `applicant` kept for
    # back-compat; new items reference the real person via `applicant_contact_id`.
    applicant: Mapped[str | None] = mapped_column(String, nullable=True)
    applicant_contact_id: Mapped[str | None] = mapped_column(
        ForeignKey("contacts.id", ondelete="SET NULL"), nullable=True
    )

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    deal_id: Mapped[str] = mapped_column(ForeignKey("deals.id", ondelete="CASCADE"), index=True)
    document_id: Mapped[str | None] = mapped_column(
        ForeignKey("documents.id", ondelete="SET NULL"), nullable=True
    )


class EmailTemplate(AuditMixin, Base):
    """Reusable email template with {{merge_field}} placeholders (Phase 2)."""

    __tablename__ = "email_templates"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    name: Mapped[str] = mapped_column(String)
    subject: Mapped[str] = mapped_column(String)
    body: Mapped[str] = mapped_column(Text)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )


class SequenceTrigger(str, enum.Enum):
    MANUAL = "MANUAL"
    DEAL_STAGE = "DEAL_STAGE"  # enroll a deal's contact when it enters trigger_stage


class EnrollmentStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class Sequence(AuditMixin, Base):
    """A drip sequence: ordered templated emails sent on a delay (Phase 2)."""

    __tablename__ = "sequences"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    name: Mapped[str] = mapped_column(String)
    trigger: Mapped[SequenceTrigger] = mapped_column(
        SAEnum(SequenceTrigger), default=SequenceTrigger.MANUAL
    )
    trigger_stage: Mapped[DealStage | None] = mapped_column(SAEnum(DealStage), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    steps: Mapped[list[SequenceStep]] = relationship(
        back_populates="sequence", order_by="SequenceStep.step_order", cascade="all, delete-orphan"
    )


class SequenceStep(AuditMixin, Base):
    __tablename__ = "sequence_steps"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    step_order: Mapped[int] = mapped_column()
    delay_hours: Mapped[int] = mapped_column(default=0)  # after enrollment / previous step
    # Delivery channel: "EMAIL" (default) or "SMS". Stored as a plain string to
    # keep migrations simple; validated by the schema.
    channel: Mapped[str] = mapped_column(String, default="EMAIL", server_default="EMAIL")

    sequence_id: Mapped[str] = mapped_column(
        ForeignKey("sequences.id", ondelete="CASCADE"), index=True
    )
    template_id: Mapped[str] = mapped_column(ForeignKey("email_templates.id", ondelete="CASCADE"))
    sequence: Mapped[Sequence] = relationship(back_populates="steps")


class SequenceEnrollment(AuditMixin, Base):
    __tablename__ = "sequence_enrollments"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=_id)
    status: Mapped[EnrollmentStatus] = mapped_column(
        SAEnum(EnrollmentStatus), default=EnrollmentStatus.ACTIVE
    )
    current_step: Mapped[int] = mapped_column(default=0)
    next_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    organization_id: Mapped[str] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    sequence_id: Mapped[str] = mapped_column(ForeignKey("sequences.id", ondelete="CASCADE"))
    contact_id: Mapped[str] = mapped_column(ForeignKey("contacts.id", ondelete="CASCADE"))


# NOTE: credit/lender models (CreditCheck, QualificationResult, LenderSubmission,
# Consent) arrive in Phase 7. See PLAN.md §6 and §11.
