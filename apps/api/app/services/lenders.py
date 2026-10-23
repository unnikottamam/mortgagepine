"""Default lender list + provisioning (Settings → Brokerage).

A brokerage picks from these when setting a deal's lender, and can add/remove
their own. New orgs are seeded with the Canadian defaults; existing orgs are
backfilled by migration. This module's DEFAULT_LENDERS is pure data so the
migration can import it; ensure_defaults imports the model lazily.
"""

from __future__ import annotations

# Canada's big banks + the monoline/other lenders brokers most commonly place
# mortgages with. Brokers tailor the list in Settings.
DEFAULT_LENDERS: list[str] = [
    # Big Six banks
    "RBC Royal Bank",
    "TD Canada Trust",
    "Scotiabank",
    "BMO Bank of Montreal",
    "CIBC",
    "National Bank of Canada",
    # Other banks / popular lenders
    "Desjardins",
    "Tangerine",
    "Equitable Bank",
    "First National Financial",
    "MCAP",
    "Merix Financial",
    "CMLS Financial",
    "Home Trust",
    "Community Trust",
    "RFA Mortgage Corporation",
    "B2B Bank",
    "Manulife Bank",
    "Canada Life",
    "ATB Financial",
    "Meridian Credit Union",
    "Vancity",
    "HSBC Bank Canada",
]


def ensure_defaults(db, org_id: str) -> list:
    """Insert any missing default lenders for the org (idempotent by name).
    Joins the caller's transaction (no commit)."""
    from sqlalchemy import select

    from app.models import Lender

    existing = {
        name for (name,) in db.execute(
            select(Lender.name).where(Lender.organization_id == org_id)
        ).all()
    }
    created = []
    for name in DEFAULT_LENDERS:
        if name in existing:
            continue
        lender = Lender(organization_id=org_id, name=name)
        db.add(lender)
        created.append(lender)
    if created:
        db.flush()
    return created
