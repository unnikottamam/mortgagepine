from __future__ import annotations

import re
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, field_validator

_EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def _phone_digits(value: str) -> str:
    d = re.sub(r"\D", "", value or "")
    if len(d) == 11 and d.startswith("1"):
        d = d[1:]
    return d


def normalize_phone_ca(value: str) -> str:
    """Store Canadian phones as the 10 NANP digits (format on display only)."""
    d = _phone_digits(value)
    if len(d) != 10:
        raise ValueError("phone must be a 10-digit Canadian number")
    return d


def normalize_phone_lenient(value: str | None) -> str | None:
    """Store 10 digits if parseable, else the trimmed input (never raises)."""
    if value is None:
        return None
    v = value.strip()
    if not v:
        return None
    d = _phone_digits(v)
    return d if len(d) == 10 else v


def validate_email(value: str) -> str:
    v = (value or "").strip().lower()
    if not _EMAIL_RE.match(v):
        raise ValueError("invalid email address")
    return v


class TenantOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    slug: str
    custom_domain: str | None = None
    site_headline: str | None = None
    site_subheadline: str | None = None
    site_about: str | None = None
    site_cta: str | None = None
    has_logo: bool = False
    has_person_image: bool = False
    # Regulatory identity for the public-site compliance footer (Canada:
    # advertising must disclose the authorized brokerage name + licence number).
    legal_name: str | None = None
    license_number: str | None = None
    province: str | None = None
    theme: dict | None = None  # brokerage public-site visual design
    # Social/web links for the site footer.
    social_website: str | None = None
    social_linkedin: str | None = None
    social_facebook: str | None = None
    social_instagram: str | None = None
    social_twitter: str | None = None


class SiteContent(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    site_headline: str | None = None
    site_subheadline: str | None = None
    site_about: str | None = None
    site_cta: str | None = None
    has_logo: bool = False
    has_person_image: bool = False


SITE_BLOCK_KINDS = {
    "hero", "about", "services", "testimonials", "faq", "cta",
    "stats", "steps", "logos", "contact",
}


class SiteBlockOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    kind: str
    position: int
    visible: bool
    data: dict


class SiteBlockCreate(BaseModel):
    kind: str
    data: dict = {}

    @field_validator("kind")
    @classmethod
    def _kind(cls, v: str) -> str:
        if v not in SITE_BLOCK_KINDS:
            raise ValueError(f"unknown block kind: {v}")
        return v


class SiteBlockUpdate(BaseModel):
    data: dict | None = None
    visible: bool | None = None


class SiteBlockReorder(BaseModel):
    ids: list[str]


class BlogPostRow(BaseModel):
    """List view (no body) for the in-app editor and public index."""
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    slug: str
    excerpt: str | None = None
    published: bool
    published_at: datetime | None = None


class BlogPostOut(BlogPostRow):
    body: str = ""
    data: dict | None = None


class BlogPostCreate(BaseModel):
    title: str
    excerpt: str | None = None
    body: str = ""
    data: dict | None = None
    published: bool = False

    @field_validator("title")
    @classmethod
    def _title(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("title is required")
        return v


class BlogPostUpdate(BaseModel):
    title: str | None = None
    excerpt: str | None = None
    body: str | None = None
    data: dict | None = None
    published: bool | None = None


class SiteAssetOut(BaseModel):
    id: str
    url: str


class SitePageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    slug: str
    title: str | None = None
    data: dict
    published: bool


class SitePageRow(BaseModel):
    """List/nav view — no `data`."""
    model_config = ConfigDict(from_attributes=True)

    id: str
    slug: str
    title: str | None = None
    published: bool


class SitePageSave(BaseModel):
    data: dict
    title: str | None = None
    published: bool | None = None


class SitePageCreate(BaseModel):
    title: str
    slug: str | None = None

    @field_validator("title")
    @classmethod
    def _title(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("title is required")
        return v


class SiteContentUpdate(BaseModel):
    site_headline: str | None = None
    site_subheadline: str | None = None
    site_about: str | None = None
    site_cta: str | None = None


class DashboardStats(BaseModel):
    leads: int
    contacts: int
    open_deals: int
    open_tasks: int


class ReportStageRow(BaseModel):
    stage: str
    count: int
    value: float


class ReportSourceRow(BaseModel):
    source: str
    leads: int
    converted: int
    conversion_rate: float  # 0..1


class ReportMonthRow(BaseModel):
    month: str  # YYYY-MM
    count: int
    volume: float


class AuditLogRow(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    action: str
    entity_type: str | None = None
    entity_id: str | None = None
    summary: str
    ip: str | None = None
    actor_email: str | None = None
    created_at: datetime


class AuditPage(BaseModel):
    items: list[AuditLogRow]
    total: int
    actions: list[str]  # distinct action types present (for the filter dropdown)


class ReportsOut(BaseModel):
    open_pipeline_value: float
    funded_count: int
    funded_volume: float
    lead_count: int
    converted_count: int
    conversion_rate: float
    commission_rate: float  # the org default rate used for the estimate
    estimated_commission: float  # on funded volume (per-deal effective rates)
    pipeline_commission: float  # expected commission across the open pipeline
    pipeline: list[ReportStageRow]
    sources: list[ReportSourceRow]
    funded_by_month: list[ReportMonthRow]


class LeadApplicantIn(BaseModel):
    """An additional applicant on a lead. Mandatory fields mirror the primary:
    a name is required; email/phone are normalized leniently if given."""

    name: str
    email: str | None = None
    phone: str | None = None

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("each applicant needs a name")
        return v

    @field_validator("email")
    @classmethod
    def _email(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return None
        return v.strip().lower()

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        return normalize_phone_lenient(v)


class LeadCreate(BaseModel):
    name: str
    email: str | None = None
    phone: str | None = None
    message: str | None = None
    source: str | None = "website"
    # Optional co-applicants ("applying with someone"). The list is preferred;
    # the single co_* fields are kept for older/public form payloads.
    co_applicants: list[LeadApplicantIn] = []
    co_name: str | None = None
    co_email: str | None = None
    co_phone: str | None = None

    @field_validator("email", "co_email")
    @classmethod
    def _email(cls, v: str | None) -> str | None:
        # Lenient for public leads: normalize if present, don't reject the lead.
        if v is None or not v.strip():
            return None
        return v.strip().lower()

    @field_validator("phone", "co_phone")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        return normalize_phone_lenient(v)

    @field_validator("co_name")
    @classmethod
    def _co_name(cls, v: str | None) -> str | None:
        return (v or "").strip() or None

    def all_co_applicants(self) -> list[LeadApplicantIn]:
        """Co-applicants from the list plus the legacy single co_* fields."""
        out = list(self.co_applicants)
        if self.co_name:
            out.append(LeadApplicantIn(name=self.co_name, email=self.co_email, phone=self.co_phone))
        return out


class LeadOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str


class LeadApplicantInfo(BaseModel):
    name: str
    email: str | None = None
    phone: str | None = None


class LeadRow(BaseModel):
    id: str
    name: str | None = None
    email: str | None = None
    phone: str | None = None
    source: str | None = None
    message: str | None = None
    status: str
    contact_id: str | None = None
    assignee_id: str | None = None
    assignee_name: str | None = None
    # Additional applicants captured on the form (name + any contact details).
    co_applicants: list[LeadApplicantInfo] = []
    created_at: datetime


class LeadAssign(BaseModel):
    assignee_id: str | None = None


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str | None = None
    email: str
    role: str
    nmls_id: str | None = None


class UserCreate(BaseModel):
    """An admin adding a teammate to the brokerage. They receive an emailed link
    to set their own password (no password is set here)."""

    name: str
    email: str
    role: str = "AGENT"  # AGENT or ADMIN (never OWNER via this path)
    nmls_id: str | None = None

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        v = (v or "").strip().lower()
        if not _EMAIL_RE.match(v):
            raise ValueError("a valid email is required")
        return v

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("name is required")
        return v

    @field_validator("role")
    @classmethod
    def _role(cls, v: str) -> str:
        v = (v or "AGENT").upper()
        if v not in {"AGENT", "ADMIN"}:
            raise ValueError("role must be AGENT or ADMIN")
        return v


class UserInviteOut(BaseModel):
    id: str
    name: str | None = None
    email: str
    role: str
    nmls_id: str | None = None
    invite_link: str  # share with the invitee to set their password


class AgentProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name: str | None = None
    email: str
    title: str | None = None
    nmls_id: str | None = None
    signature: str | None = None
    social_website: str | None = None
    social_linkedin: str | None = None
    social_facebook: str | None = None
    social_instagram: str | None = None
    social_twitter: str | None = None
    has_photo: bool = False
    branding_enabled: bool = True  # whether the brokerage lets agents use their own
    # Individual agent public site:
    site_slug: str | None = None
    custom_domain: str | None = None
    site_headline: str | None = None
    site_about: str | None = None
    theme: dict | None = None


class AgentProfileUpdate(BaseModel):
    name: str | None = None
    title: str | None = None
    nmls_id: str | None = None
    signature: str | None = None
    social_website: str | None = None
    social_linkedin: str | None = None
    social_facebook: str | None = None
    social_instagram: str | None = None
    social_twitter: str | None = None
    site_slug: str | None = None
    custom_domain: str | None = None
    site_headline: str | None = None
    site_about: str | None = None
    theme: dict | None = None


class AgentSiteCard(BaseModel):
    """Public team-index row for an agent with a site."""
    slug: str
    name: str
    title: str | None = None
    has_photo: bool = False
    user_id: str


class AgentSiteOut(BaseModel):
    """Public individual-agent site: profile header + content blocks."""
    user_id: str
    slug: str
    name: str
    title: str | None = None
    nmls_id: str | None = None
    headline: str | None = None
    about: str | None = None
    has_photo: bool = False
    theme: dict | None = None
    social_website: str | None = None
    social_linkedin: str | None = None
    social_facebook: str | None = None
    social_instagram: str | None = None
    social_twitter: str | None = None
    blocks: list[SiteBlockOut] = []
    brokerage_name: str
    brokerage_license: str | None = None
    province: str | None = None


class AcceptInviteIn(BaseModel):
    token: str
    password: str

    @field_validator("password")
    @classmethod
    def _password(cls, v: str) -> str:
        if len(v or "") < 8:
            raise ValueError("password must be at least 8 characters")
        return v


class LeadStatusUpdate(BaseModel):
    status: str


class LeadConvertOut(BaseModel):
    contact_id: str
    deal_id: str | None = None  # set when a co-applicant triggered an application


class DealOut(BaseModel):
    id: str
    stage: str
    loan_amount: float | None = None
    interest_rate: float | None = None
    product: str | None = None
    segment: str | None = None
    segment_label: str | None = None
    lender: str | None = None
    closing_date: datetime | None = None
    renewal_date: date | None = None
    commission_rate: float  # effective rate (deal override or org default), fraction
    commission_rate_override: float | None = None  # per-deal override, if set
    expected_commission: float | None = None  # loan_amount * effective rate
    contact_id: str
    contact_name: str  # primary applicant (back-compat)
    applicant_names: list[str] = []  # all applicants, primary first


class DealUpdate(BaseModel):
    """Editing a deal's financials. All fields optional; commission_rate may be
    set to null to clear a per-deal override and fall back to the org default."""

    loan_amount: float | None = None
    interest_rate: float | None = None
    product: str | None = None
    segment: str | None = None
    lender: str | None = None
    closing_date: datetime | None = None
    renewal_date: date | None = None
    commission_rate: float | None = None

    @field_validator("loan_amount")
    @classmethod
    def _amount(cls, v: float | None) -> float | None:
        if v is not None and v < 0:
            raise ValueError("loan amount can't be negative")
        return v

    @field_validator("interest_rate", "commission_rate")
    @classmethod
    def _rate(cls, v: float | None) -> float | None:
        if v is not None and not (0 <= v <= 1):
            raise ValueError("rate must be a fraction between 0 and 1")
        return v


class DealStageUpdate(BaseModel):
    stage: str


class ApplicantOut(BaseModel):
    id: str
    contact_id: str
    name: str
    email: str | None = None
    role: str
    is_primary: bool
    order: int


class ApplicantAdd(BaseModel):
    """Add an existing contact (contact_id) or create a new person inline."""
    contact_id: str | None = None
    first_name: str | None = None
    last_name: str | None = None
    email: str | None = None
    phone: str | None = None
    role: str = "CO_BORROWER"


class ApplicantUpdate(BaseModel):
    role: str | None = None
    make_primary: bool = False


class DealCreate(BaseModel):
    contact_id: str
    product: str | None = None
    segment: str | None = None
    loan_amount: float | None = None
    interest_rate: float | None = None
    lender: str | None = None
    closing_date: datetime | None = None
    commission_rate: float | None = None
    stage: str = "INQUIRY"

    @field_validator("loan_amount")
    @classmethod
    def _amount(cls, v: float | None) -> float | None:
        if v is not None and v < 0:
            raise ValueError("loan amount can't be negative")
        return v

    @field_validator("interest_rate", "commission_rate")
    @classmethod
    def _rate(cls, v: float | None) -> float | None:
        if v is not None and not (0 <= v <= 1):
            raise ValueError("rate must be a fraction between 0 and 1")
        return v


class ContactRow(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    first_name: str
    last_name: str | None = None
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    created_at: datetime


class ContactUpdate(BaseModel):
    """Editing a contact. Email, phone, and address are mandatory and validated."""

    first_name: str
    last_name: str | None = None
    email: str
    phone: str
    address: str

    @field_validator("first_name", "address")
    @classmethod
    def _required(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("this field is required")
        return v

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        return validate_email(v)

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str) -> str:
        return normalize_phone_ca(v)


class ContactCreate(BaseModel):
    """Create a contact (e.g. inline from the lead / appointment / deal forms).
    Only a first name is required; email/phone are validated when provided."""

    first_name: str
    last_name: str | None = None
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    owner_id: str | None = None  # admins may assign; otherwise the acting user

    @field_validator("first_name")
    @classmethod
    def _required(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("first name is required")
        return v

    @field_validator("email")
    @classmethod
    def _email(cls, v: str | None) -> str | None:
        v = (v or "").strip()
        return validate_email(v) if v else None

    @field_validator("phone")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        v = (v or "").strip()
        return normalize_phone_ca(v) if v else None


class ActivityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    type: str
    body: str
    created_at: datetime


class ActivityCreate(BaseModel):
    type: str = "NOTE"
    body: str


class ActivityFeedRow(BaseModel):
    """A recent activity across the org, with its contact's name (dashboard feed)."""

    id: str
    type: str
    body: str
    created_at: datetime
    contact_id: str
    contact_name: str


class ContactDetail(BaseModel):
    id: str
    first_name: str
    last_name: str | None = None
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    created_at: datetime
    deals: list[DealOut] = []
    activities: list[ActivityOut] = []


class TaskRow(BaseModel):
    id: str
    title: str
    due_at: datetime | None = None
    done: bool
    contact_id: str | None = None
    contact_name: str | None = None
    created_at: datetime


class TaskCreate(BaseModel):
    title: str
    due_at: datetime | None = None
    contact_id: str | None = None

    @field_validator("title")
    @classmethod
    def _title_required(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("title is required")
        return v


class TaskUpdate(BaseModel):
    done: bool | None = None
    title: str | None = None
    due_at: datetime | None = None


class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    doc_type: str
    name: str | None = None
    filename: str
    status: str
    extracted: dict | None = None
    contact_id: str
    created_at: datetime
    deleted_at: datetime | None = None  # set when superseded/removed (purges ~10d later)


class DocumentConfirm(BaseModel):
    extracted: dict | None = None  # agent-corrected fields


class ChecklistItemCreate(BaseModel):
    # Label optional — the server fills a sensible default from the type if blank
    # (e.g. "Supporting document" for OTHER).
    label: str = ""
    doc_type: str = "OTHER"
    required: bool = True
    applicant_contact_id: str | None = None  # which applicant this doc is for


class ChecklistItemOut(BaseModel):
    id: str
    label: str
    doc_type: str
    required: bool
    status: str  # MISSING | UPLOADED | CONFIRMED
    document_id: str | None = None
    filename: str | None = None  # agent-only; nulled for the client portal
    applicant_contact_id: str | None = None
    applicant_name: str | None = None  # resolved display name of the applicant


class PortalDeal(BaseModel):
    deal_id: str
    stage: str
    product: str | None = None
    items: list[ChecklistItemOut] = []


class PortalView(BaseModel):
    contact_first_name: str
    org_name: str
    deals: list[PortalDeal] = []


class PortalLink(BaseModel):
    token: str


class PortalInfo(BaseModel):
    org_name: str
    email_masked: str | None = None  # where the secure link will be sent
    has_email: bool = False


class PortalVerifyIn(BaseModel):
    code: str


class PortalSession(BaseModel):
    session_token: str
    contact_first_name: str


class ContactIncomeOut(BaseModel):
    annual_income: float | None = None
    source: str | None = None  # which confirmed document it came from


class DealIncomeRow(BaseModel):
    contact_id: str
    name: str
    role: str
    annual_income: float | None = None
    source: str | None = None
    counted: bool  # included in household qualifying income (borrowers, not guarantors)


class DealIncomeOut(BaseModel):
    combined_annual_income: float
    borrower_count: int
    breakdown: list[DealIncomeRow] = []


class AttendeeIn(BaseModel):
    name: str | None = None
    email: str

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        return validate_email(v)


class AttendeeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str | None = None
    email: str
    status: str


class MeetingCreate(BaseModel):
    title: str
    start_at: datetime
    duration_minutes: int = 60
    location: str | None = None
    notes: str | None = None
    repeat: str = "none"  # none | weekly | biweekly | monthly
    occurrences: int = 1  # total meetings in the series (1 = non-recurring)
    attendees: list[AttendeeIn] = []

    @field_validator("title")
    @classmethod
    def _title(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("title is required")
        return v

    @field_validator("repeat")
    @classmethod
    def _repeat(cls, v: str) -> str:
        v = (v or "none").strip().lower()
        if v not in {"none", "weekly", "biweekly", "monthly"}:
            raise ValueError("invalid repeat")
        return v

    @field_validator("occurrences")
    @classmethod
    def _occ(cls, v: int) -> int:
        return max(1, min(v, 52))


class MeetingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    start_at: datetime
    end_at: datetime
    location: str | None = None
    notes: str | None = None
    contact_id: str
    series_id: str | None = None
    attendees: list[AttendeeOut] = []


class MeetingRow(BaseModel):
    id: str
    title: str
    start_at: datetime
    end_at: datetime
    location: str | None = None
    contact_id: str
    contact_name: str
    series_id: str | None = None


class MeetingUpdate(BaseModel):
    title: str | None = None
    start_at: datetime | None = None
    duration_minutes: int | None = None
    location: str | None = None
    notes: str | None = None


class CalendarFeed(BaseModel):
    url: str
    timezone: str


class WebhookInfo(BaseModel):
    url: str
    token: str


class BookingSlots(BaseModel):
    timezone: str
    slots: list[datetime] = []


class BookingRequest(BaseModel):
    name: str
    email: str
    phone: str | None = None
    start_at: datetime
    title: str | None = None
    co_name: str | None = None
    co_email: str | None = None
    co_phone: str | None = None

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("name is required")
        return v

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        return validate_email(v)

    @field_validator("co_name")
    @classmethod
    def _co_name(cls, v: str | None) -> str | None:
        return (v or "").strip() or None

    @field_validator("co_email")
    @classmethod
    def _co_email(cls, v: str | None) -> str | None:
        if v is None or not v.strip():
            return None
        return v.strip().lower()

    @field_validator("co_phone")
    @classmethod
    def _co_phone(cls, v: str | None) -> str | None:
        return normalize_phone_lenient(v)


class BookingOut(BaseModel):
    meeting_id: str
    start_at: datetime


class HostResolveOut(BaseModel):
    """Maps a hostname to a site: a brokerage, or an agent (on their own domain)."""
    org_key: str
    agent_slug: str | None = None


class LenderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str


class OrgOptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str


class OrgOptionCreate(BaseModel):
    name: str

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("name is required")
        return v


class LenderCreate(BaseModel):
    name: str

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("lender name is required")
        return v


class OrgSettings(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name: str
    slug: str = ""  # tenant key for the public site URL (read-only)
    custom_domain: str | None = None  # e.g. "acmemortgage.ca"
    timezone: str
    work_start_hour: int
    work_end_hour: int
    slot_minutes: int
    workdays: str
    reminder_lead_minutes: int
    commission_rate: float  # org default finder's-fee rate, fraction (0.01 = 1%)
    email_signature: str | None = None
    social_website: str | None = None
    social_linkedin: str | None = None
    social_facebook: str | None = None
    social_instagram: str | None = None
    social_twitter: str | None = None
    legal_name: str | None = None
    license_number: str | None = None
    province: str | None = None
    allow_agent_branding: bool = True
    agent_data_scope: str = "own"  # "own" | "org" — agent record visibility
    theme: dict | None = None  # brokerage public-site visual design


class OrgSettingsUpdate(BaseModel):
    timezone: str | None = None
    work_start_hour: int | None = None
    work_end_hour: int | None = None
    slot_minutes: int | None = None
    workdays: str | None = None
    reminder_lead_minutes: int | None = None
    commission_rate: float | None = None
    email_signature: str | None = None
    social_website: str | None = None
    social_linkedin: str | None = None
    social_facebook: str | None = None
    social_instagram: str | None = None
    social_twitter: str | None = None
    legal_name: str | None = None
    license_number: str | None = None
    province: str | None = None
    allow_agent_branding: bool | None = None
    agent_data_scope: str | None = None
    theme: dict | None = None
    custom_domain: str | None = None

    @field_validator("work_start_hour", "work_end_hour")
    @classmethod
    def _hour(cls, v: int | None) -> int | None:
        if v is not None and not (0 <= v <= 23):
            raise ValueError("hour must be 0–23")
        return v

    @field_validator("slot_minutes")
    @classmethod
    def _slot(cls, v: int | None) -> int | None:
        if v is not None and v not in {15, 20, 30, 45, 60}:
            raise ValueError("slot must be 15, 20, 30, 45, or 60")
        return v

    @field_validator("commission_rate")
    @classmethod
    def _commission(cls, v: float | None) -> float | None:
        if v is not None and not (0 <= v <= 1):
            raise ValueError("commission rate must be a fraction between 0 and 1")
        return v


class AvailabilityBlockOut(BaseModel):
    id: str
    day: date
    start_minute: int | None = None  # minutes from midnight; None/None => whole day
    end_minute: int | None = None
    note: str | None = None


class AvailabilityBlockCreate(BaseModel):
    day: date
    start_minute: int | None = None
    end_minute: int | None = None
    note: str | None = None

    @field_validator("note")
    @classmethod
    def _note(cls, v: str | None) -> str | None:
        return (v or "").strip() or None

    @field_validator("start_minute", "end_minute")
    @classmethod
    def _minute(cls, v: int | None) -> int | None:
        if v is not None and not (0 <= v <= 24 * 60):
            raise ValueError("minute must be between 0 and 1440")
        return v


class RsvpOut(BaseModel):
    meeting_title: str
    start_at: datetime
    status: str


class EmailPreviewIn(BaseModel):
    """Lenient input for the live template preview (fields may be mid-edit).
    `signature` overrides the org's saved signature (for the signature editor)."""

    subject: str = ""
    body: str = ""
    signature: str | None = None


class EmailSend(BaseModel):
    subject: str
    body: str

    @field_validator("subject", "body")
    @classmethod
    def _required(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("this field is required")
        return v


class TemplateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    subject: str
    body: str


class TemplateCreate(BaseModel):
    name: str
    subject: str
    body: str

    @field_validator("name", "subject", "body")
    @classmethod
    def _required(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("this field is required")
        return v


class SequenceOut(BaseModel):
    id: str
    name: str
    trigger: str
    trigger_stage: str | None = None
    active: bool
    step_count: int


class SequenceStepIn(BaseModel):
    template_id: str
    delay_hours: int = 0
    channel: str = "EMAIL"  # "EMAIL" | "SMS"

    @field_validator("channel")
    @classmethod
    def _channel(cls, v: str) -> str:
        v = (v or "EMAIL").upper()
        if v not in ("EMAIL", "SMS"):
            raise ValueError("channel must be EMAIL or SMS")
        return v


class SequenceStepOut(BaseModel):
    template_id: str
    template_name: str
    delay_hours: int
    step_order: int
    channel: str = "EMAIL"


class SequenceSave(BaseModel):
    name: str
    trigger: str = "MANUAL"
    trigger_stage: str | None = None
    active: bool = True
    steps: list[SequenceStepIn] = []

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("name is required")
        return v


class SequenceDetail(BaseModel):
    id: str
    name: str
    trigger: str
    trigger_stage: str | None = None
    active: bool
    steps: list[SequenceStepOut] = []


class EnrollmentOut(BaseModel):
    id: str
    sequence_id: str
    sequence_name: str
    status: str
    current_step: int
    step_count: int
    next_run_at: datetime | None = None


class EnrollRequest(BaseModel):
    sequence_id: str


class LandTransferIn(BaseModel):
    price: float
    province: str | None = None  # ON | BC | AB | QC | MB | SK | NB | NS | PE | NL | OTHER
    first_time_buyer: bool = False
    toronto: bool = False


class GstRebateIn(BaseModel):
    price: float  # pre-tax home price
    province: str | None = None
    first_time_buyer: bool = False


class ClosingCostsIn(BaseModel):
    price: float
    down_payment: float = 0.0
    province: str | None = None
    first_time_buyer: bool = False
    toronto: bool = False
    amortization_years: int = 25


class LoginIn(BaseModel):
    email: str
    password: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class MeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    name: str | None = None
    role: str
    organization_id: str
    is_platform_admin: bool = False


class PlatformOrgRow(BaseModel):
    """A brokerage as seen from the platform operator console."""

    id: str
    name: str
    slug: str
    province: str | None = None
    users: int
    leads: int
    contacts: int
    deals: int
    created_at: datetime


class PlatformOrgCreate(BaseModel):
    name: str
    owner_email: str | None = None  # optional: also invite an owner
    owner_name: str | None = None

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("brokerage name is required")
        return v


class PlatformOrgCreated(BaseModel):
    id: str
    name: str
    slug: str
    owner_invite_link: str | None = None


class ImpersonateOut(BaseModel):
    access_token: str
    organization_id: str
    organization_name: str
    acting_as_email: str


class RegisterIn(BaseModel):
    organization_name: str
    email: str
    password: str
    name: str | None = None
