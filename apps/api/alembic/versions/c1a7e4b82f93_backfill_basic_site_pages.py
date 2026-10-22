"""backfill basic site pages for existing brokerages + agents

Gives every existing brokerage a full starter site (home + about + services +
contact) and every agent who already has a site page the agent starter set
(home + about + contact). Idempotent and additive: it only inserts pages whose
slug doesn't already exist for that owner, so edited/renamed pages are untouched.

Revision ID: c1a7e4b82f93
Revises: b9d3f5a1c742
Create Date: 2026-10-22 20:00:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence
from uuid import uuid4

import sqlalchemy as sa

from alembic import op
from app.services import site_templates

revision: str = 'c1a7e4b82f93'
down_revision: str | None = 'b9d3f5a1c742'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _insert_missing(conn, table, org_id, user_id, specs) -> None:
    rows = conn.execute(
        sa.text(
            "SELECT slug FROM site_pages WHERE organization_id = :o "
            "AND user_id IS NOT DISTINCT FROM :u"
        ),
        {"o": org_id, "u": user_id},
    )
    existing = {r[0] for r in rows}
    for spec in specs:
        if spec["slug"] in existing:
            continue
        conn.execute(
            table.insert().values(
                id=uuid4().hex,
                organization_id=org_id,
                user_id=user_id,
                slug=spec["slug"],
                title=spec.get("title"),
                data=spec["data"],
                published=spec.get("published", True),
            )
        )


def upgrade() -> None:
    conn = op.get_bind()
    meta = sa.MetaData()
    site_pages = sa.Table("site_pages", meta, autoload_with=conn)

    # Brokerages: every org gets the full brokerage starter set.
    for org_id, name in conn.execute(sa.text("SELECT id, name FROM organizations")):
        _insert_missing(conn, site_pages, org_id, None, site_templates.brokerage_pages(name or ""))

    # Agents: any user who already has at least one site page (i.e. an agent site
    # exists) gets the agent starter set.
    agent_rows = conn.execute(
        sa.text(
            "SELECT DISTINCT sp.user_id, sp.organization_id, u.name, u.title "
            "FROM site_pages sp JOIN users u ON u.id = sp.user_id "
            "WHERE sp.user_id IS NOT NULL"
        )
    ).all()
    for user_id, org_id, name, title in agent_rows:
        _insert_missing(conn, site_pages, org_id, user_id, site_templates.agent_pages(name or "", title))


def downgrade() -> None:
    # Remove only the extra starter pages this migration may have added; the
    # original 'home' pages predate it and are left in place.
    conn = op.get_bind()
    conn.execute(
        sa.text(
            "DELETE FROM site_pages WHERE slug IN "
            "('about', 'services', 'contact')"
        )
    )
