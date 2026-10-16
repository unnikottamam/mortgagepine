from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, field_validator


class TenantOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    slug: str
    custom_domain: str | None = None


class DashboardStats(BaseModel):
    leads: int
    contacts: int
    open_deals: int
    open_tasks: int


class LeadCreate(BaseModel):
    name: str
    email: str | None = None
    phone: str | None = None
    message: str | None = None
    source: str | None = "website"


class LeadOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str


class LeadRow(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str | None = None
    email: str | None = None
    phone: str | None = None
    source: str | None = None
    message: str | None = None
    status: str
    contact_id: str | None = None
    created_at: datetime


class LeadStatusUpdate(BaseModel):
    status: str


class LeadConvertOut(BaseModel):
    contact_id: str


class DealOut(BaseModel):
    id: str
    stage: str
    loan_amount: float | None = None
    product: str | None = None
    lender: str | None = None
    contact_id: str
    contact_name: str


class DealStageUpdate(BaseModel):
    stage: str


class DealCreate(BaseModel):
    contact_id: str
    product: str | None = None
    loan_amount: float | None = None
    stage: str = "INQUIRY"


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
    """Editing a contact. Email, phone, and address are mandatory (non-empty)."""

    first_name: str
    last_name: str | None = None
    email: str
    phone: str
    address: str

    @field_validator("first_name", "email", "phone", "address")
    @classmethod
    def _required(cls, v: str) -> str:
        v = (v or "").strip()
        if not v:
            raise ValueError("this field is required")
        return v


class ActivityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    type: str
    body: str
    created_at: datetime


class ActivityCreate(BaseModel):
    type: str = "NOTE"
    body: str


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


class RegisterIn(BaseModel):
    organization_name: str
    email: str
    password: str
    name: str | None = None
