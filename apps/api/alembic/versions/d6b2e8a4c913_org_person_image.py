"""org person image (headshot)

Revision ID: d6b2e8a4c913
Revises: c5a9d31f8e42
Create Date: 2026-10-20 21:30:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = 'd6b2e8a4c913'
down_revision: str | None = 'c5a9d31f8e42'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('organizations', sa.Column('person_image_key', sa.String(), nullable=True))
    op.add_column('organizations', sa.Column('person_image_content_type', sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column('organizations', 'person_image_content_type')
    op.drop_column('organizations', 'person_image_key')
