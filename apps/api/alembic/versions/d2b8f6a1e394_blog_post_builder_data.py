"""blog post visual-builder data

Adds an optional Puck document (JSON) to blog posts so a post can be designed
with the same block library as site pages. Nullable; posts without it keep
rendering from their text body.

Revision ID: d2b8f6a1e394
Revises: c1a7e4b82f93
Create Date: 2026-10-23 12:00:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = 'd2b8f6a1e394'
down_revision: str | None = 'c1a7e4b82f93'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('blog_posts', sa.Column('data', sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column('blog_posts', 'data')
