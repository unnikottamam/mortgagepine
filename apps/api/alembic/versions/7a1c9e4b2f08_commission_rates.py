"""commission rates: org default + per-deal override

Revision ID: 7a1c9e4b2f08
Revises: 49183552dedf
Create Date: 2026-10-20 15:00:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = '7a1c9e4b2f08'
down_revision: str | None = '49183552dedf'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Org default finder's-fee rate (fraction of loan amount). Existing rows get
    # the historical 1% default via server_default.
    op.add_column(
        'organizations',
        sa.Column(
            'commission_rate',
            sa.Numeric(6, 4),
            nullable=False,
            server_default='0.01',
        ),
    )
    # Per-deal override; null => use the org default.
    op.add_column('deals', sa.Column('commission_rate', sa.Numeric(6, 4), nullable=True))


def downgrade() -> None:
    op.drop_column('deals', 'commission_rate')
    op.drop_column('organizations', 'commission_rate')
