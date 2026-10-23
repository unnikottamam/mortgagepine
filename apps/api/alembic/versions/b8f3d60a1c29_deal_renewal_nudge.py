"""deal renewal date + nudge guard

Adds deals.renewal_date (mortgage term maturity) and renewal_nudged_at (guards
the rate-review nudge against repeats). See services/renewals.py.

Revision ID: b8f3d60a1c29
Revises: a7e1c45b9d02
Create Date: 2026-10-23 18:00:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = 'b8f3d60a1c29'
down_revision: str | None = 'a7e1c45b9d02'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('deals', sa.Column('renewal_date', sa.Date(), nullable=True))
    op.add_column('deals', sa.Column('renewal_nudged_at', sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column('deals', 'renewal_nudged_at')
    op.drop_column('deals', 'renewal_date')
