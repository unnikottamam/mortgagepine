"""availability blocks: specific days off for booking

Revision ID: 9d3e2a7c1f55
Revises: 8c2d1f0a9b34
Create Date: 2026-10-20 17:30:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = '9d3e2a7c1f55'
down_revision: str | None = '8c2d1f0a9b34'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        'availability_blocks',
        sa.Column('id', sa.String(), nullable=False),
        sa.Column('day', sa.Date(), nullable=False),
        sa.Column('note', sa.String(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('organization_id', sa.String(), nullable=False),
        sa.ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('organization_id', 'day', name='uq_org_block_day'),
    )
    op.create_index(op.f('ix_availability_blocks_day'), 'availability_blocks', ['day'])
    op.create_index(
        op.f('ix_availability_blocks_organization_id'), 'availability_blocks', ['organization_id']
    )


def downgrade() -> None:
    op.drop_index(op.f('ix_availability_blocks_organization_id'), table_name='availability_blocks')
    op.drop_index(op.f('ix_availability_blocks_day'), table_name='availability_blocks')
    op.drop_table('availability_blocks')
