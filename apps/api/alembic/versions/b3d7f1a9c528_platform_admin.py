"""platform operator flag (cross-tenant staff role)

Revision ID: b3d7f1a9c528
Revises: a2c5e8f1b347
Create Date: 2026-10-21 13:15:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = 'b3d7f1a9c528'
down_revision: str | None = 'a2c5e8f1b347'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        'users',
        sa.Column('is_platform_admin', sa.Boolean(), nullable=False, server_default='false'),
    )


def downgrade() -> None:
    op.drop_column('users', 'is_platform_admin')
