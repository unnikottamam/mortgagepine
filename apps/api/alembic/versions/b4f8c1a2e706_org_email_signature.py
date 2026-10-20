"""org email signature

Revision ID: b4f8c1a2e706
Revises: 702441b2cade
Create Date: 2026-10-20 19:30:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = 'b4f8c1a2e706'
down_revision: str | None = '702441b2cade'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('organizations', sa.Column('email_signature', sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column('organizations', 'email_signature')
