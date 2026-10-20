"""availability blocks: timeslot support (start/end minute, drop day-unique)

Revision ID: a1b7c4e9d220
Revises: 9d3e2a7c1f55
Create Date: 2026-10-20 18:30:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = 'a1b7c4e9d220'
down_revision: str | None = '9d3e2a7c1f55'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('availability_blocks', sa.Column('start_minute', sa.Integer(), nullable=True))
    op.add_column('availability_blocks', sa.Column('end_minute', sa.Integer(), nullable=True))
    # Multiple blocks per day are now allowed (whole-day + timeslots).
    op.drop_constraint('uq_org_block_day', 'availability_blocks', type_='unique')


def downgrade() -> None:
    op.create_unique_constraint(
        'uq_org_block_day', 'availability_blocks', ['organization_id', 'day']
    )
    op.drop_column('availability_blocks', 'end_minute')
    op.drop_column('availability_blocks', 'start_minute')
