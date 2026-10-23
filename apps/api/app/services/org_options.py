"""Brokerage-managed option lists (generic pick-lists keyed by `kind`).

A single home for the small lists a brokerage tailors (deal products today;
lead sources, rate types, … later). Defaults per kind seed new orgs and backfill
existing ones. Pure data (DEFAULTS/KINDS) so a migration can import it;
ensure_defaults imports the model lazily.
"""

from __future__ import annotations

# kind -> default values. Add a new kind here and it's instantly manageable.
DEFAULTS: dict[str, list[str]] = {
    "deal_product": [
        "1-year fixed",
        "2-year fixed",
        "3-year fixed",
        "4-year fixed",
        "5-year fixed",
        "7-year fixed",
        "10-year fixed",
        "3-year variable",
        "5-year variable",
        "Open variable",
        "HELOC",
        "Reverse mortgage",
    ],
}

KINDS = set(DEFAULTS)


def ensure_defaults(db, org_id: str, kind: str | None = None) -> list:
    """Insert missing default options for the org (idempotent by name), for one
    kind or all kinds. Joins the caller's transaction (no commit)."""
    from sqlalchemy import select

    from app.models import OrgOption

    kinds = [kind] if kind else list(DEFAULTS)
    created = []
    for k in kinds:
        existing = {
            name for (name,) in db.execute(
                select(OrgOption.name).where(
                    OrgOption.organization_id == org_id, OrgOption.kind == k
                )
            ).all()
        }
        for name in DEFAULTS.get(k, []):
            if name in existing:
                continue
            opt = OrgOption(organization_id=org_id, kind=k, name=name)
            db.add(opt)
            created.append(opt)
    if created:
        db.flush()
    return created
