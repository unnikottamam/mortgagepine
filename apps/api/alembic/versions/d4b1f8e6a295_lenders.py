"""brokerage lender list

Adds the lenders table and backfills the Canadian defaults for existing orgs.
See services/lenders.py.

Revision ID: d4b1f8e6a295
Revises: c9a4e71b2f38
Create Date: 2026-10-23 20:00:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence
from uuid import uuid4

import sqlalchemy as sa

from alembic import op
from app.services.lenders import DEFAULT_LENDERS

revision: str = 'd4b1f8e6a295'
down_revision: str | None = 'c9a4e71b2f38'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        'lenders',
        sa.Column('id', sa.String(), primary_key=True),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('organization_id', sa.String(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('created_by_id', sa.String(), nullable=True),
        sa.Column('updated_by_id', sa.String(), nullable=True),
        sa.ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['created_by_id'], ['users.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['updated_by_id'], ['users.id'], ondelete='SET NULL'),
        sa.UniqueConstraint('organization_id', 'name', name='uq_lender_org_name'),
    )
    op.create_index('ix_lenders_organization_id', 'lenders', ['organization_id'])

    # Backfill the defaults for every existing org.
    conn = op.get_bind()
    meta = sa.MetaData()
    lenders = sa.Table('lenders', meta, autoload_with=conn)
    for (org_id,) in conn.execute(sa.text("SELECT id FROM organizations")):
        for name in DEFAULT_LENDERS:
            conn.execute(lenders.insert().values(id=uuid4().hex, name=name, organization_id=org_id))


def downgrade() -> None:
    op.drop_index('ix_lenders_organization_id', table_name='lenders')
    op.drop_table('lenders')
