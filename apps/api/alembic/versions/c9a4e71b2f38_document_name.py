"""document optional name/label

Adds documents.name — an optional human label (e.g. "Property tax bill") or the
free-text name for an "Other" document; falls back to the doc type.

Revision ID: c9a4e71b2f38
Revises: b8f3d60a1c29
Create Date: 2026-10-23 19:00:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = 'c9a4e71b2f38'
down_revision: str | None = 'b8f3d60a1c29'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('documents', sa.Column('name', sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column('documents', 'name')
