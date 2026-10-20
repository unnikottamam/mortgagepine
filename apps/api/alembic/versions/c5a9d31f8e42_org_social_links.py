"""org social links

Revision ID: c5a9d31f8e42
Revises: b4f8c1a2e706
Create Date: 2026-10-20 20:30:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = 'c5a9d31f8e42'
down_revision: str | None = 'b4f8c1a2e706'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_COLS = ['social_website', 'social_linkedin', 'social_facebook', 'social_instagram',
         'social_twitter']


def upgrade() -> None:
    for c in _COLS:
        op.add_column('organizations', sa.Column(c, sa.String(), nullable=True))


def downgrade() -> None:
    for c in _COLS:
        op.drop_column('organizations', c)
