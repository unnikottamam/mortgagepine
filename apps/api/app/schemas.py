from __future__ import annotations

from pydantic import BaseModel, ConfigDict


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
