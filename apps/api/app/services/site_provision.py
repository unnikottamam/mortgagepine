"""Idempotent provisioning of a site's starter pages.

Given a set of page specs (from `site_templates`), create any that don't yet
exist for the owner (brokerage when user_id is None, else an agent). Matching is
by slug, so this is safe to call repeatedly and never clobbers a page the owner
has edited or deleted a sibling of.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import SitePage


def ensure_pages(
    db: Session, org_id: str, user_id: str | None, specs: list[dict], *, flush: bool = True
) -> list[SitePage]:
    existing = {
        slug for (slug,) in db.execute(
            select(SitePage.slug).where(
                SitePage.organization_id == org_id, SitePage.user_id == user_id
            )
        ).all()
    }
    created: list[SitePage] = []
    for spec in specs:
        if spec["slug"] in existing:
            continue
        page = SitePage(
            organization_id=org_id,
            user_id=user_id,
            slug=spec["slug"],
            title=spec.get("title"),
            data=spec["data"],
            published=spec.get("published", True),
        )
        db.add(page)
        created.append(page)
    if created and flush:
        db.flush()
    return created
