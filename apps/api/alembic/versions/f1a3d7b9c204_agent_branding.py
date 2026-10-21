"""per-agent personal branding (signature, socials, photo, title)

Revision ID: f1a3d7b9c204
Revises: e7c4f0d2a518
Create Date: 2026-10-21 11:00:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = 'f1a3d7b9c204'
down_revision: str | None = 'e7c4f0d2a518'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_COLS = [
    ('title', sa.String()),
    ('signature', sa.Text()),
    ('social_website', sa.String()),
    ('social_linkedin', sa.String()),
    ('social_facebook', sa.String()),
    ('social_instagram', sa.String()),
    ('social_twitter', sa.String()),
    ('photo_key', sa.String()),
    ('photo_content_type', sa.String()),
]


def upgrade() -> None:
    for name, typ in _COLS:
        op.add_column('users', sa.Column(name, typ, nullable=True))


def downgrade() -> None:
    for name, _ in reversed(_COLS):
        op.drop_column('users', name)
