"""deal mortgage segment / product type

Revision ID: c4e9a2b6d731
Revises: b3d7f1a9c528
Create Date: 2026-10-21 14:00:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = 'c4e9a2b6d731'
down_revision: str | None = 'b3d7f1a9c528'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('deals', sa.Column('segment', sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column('deals', 'segment')
