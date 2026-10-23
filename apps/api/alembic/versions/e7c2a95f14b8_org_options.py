"""brokerage option lists (org_options)

Adds the org_options table and backfills the default options per kind (deal
products) for existing orgs. See services/org_options.py.

Revision ID: e7c2a95f14b8
Revises: d4b1f8e6a295
Create Date: 2026-10-23 21:00:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence
from uuid import uuid4

import sqlalchemy as sa

from alembic import op
from app.services.org_options import DEFAULTS

revision: str = 'e7c2a95f14b8'
down_revision: str | None = 'd4b1f8e6a295'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        'org_options',
        sa.Column('id', sa.String(), primary_key=True),
        sa.Column('kind', sa.String(), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('organization_id', sa.String(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('created_by_id', sa.String(), nullable=True),
        sa.Column('updated_by_id', sa.String(), nullable=True),
        sa.ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['created_by_id'], ['users.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['updated_by_id'], ['users.id'], ondelete='SET NULL'),
        sa.UniqueConstraint('organization_id', 'kind', 'name', name='uq_org_option'),
    )
    op.create_index('ix_org_options_kind', 'org_options', ['kind'])
    op.create_index('ix_org_options_organization_id', 'org_options', ['organization_id'])

    conn = op.get_bind()
    meta = sa.MetaData()
    org_options = sa.Table('org_options', meta, autoload_with=conn)
    for (org_id,) in conn.execute(sa.text("SELECT id FROM organizations")):
        for kind, names in DEFAULTS.items():
            for name in names:
                conn.execute(org_options.insert().values(
                    id=uuid4().hex, kind=kind, name=name, organization_id=org_id,
                ))


def downgrade() -> None:
    op.drop_index('ix_org_options_organization_id', table_name='org_options')
    op.drop_index('ix_org_options_kind', table_name='org_options')
    op.drop_table('org_options')
