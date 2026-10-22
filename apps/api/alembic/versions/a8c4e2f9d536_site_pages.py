"""visual-builder pages (Puck documents)

Revision ID: a8c4e2f9d536
Revises: f7b3d1c6a248
Create Date: 2026-10-22 16:00:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = 'a8c4e2f9d536'
down_revision: str | None = 'f7b3d1c6a248'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        'site_pages',
        sa.Column('id', sa.String(), primary_key=True),
        sa.Column('slug', sa.String(), nullable=False, server_default='home'),
        sa.Column('title', sa.String(), nullable=True),
        sa.Column('data', sa.JSON(), nullable=False),
        sa.Column('published', sa.Boolean(), nullable=False, server_default='true'),
        sa.Column('organization_id', sa.String(), nullable=False),
        sa.Column('user_id', sa.String(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('created_by_id', sa.String(), nullable=True),
        sa.Column('updated_by_id', sa.String(), nullable=True),
        sa.ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.UniqueConstraint('organization_id', 'user_id', 'slug', name='uq_site_page_owner_slug'),
    )
    op.create_index('ix_site_pages_organization_id', 'site_pages', ['organization_id'])
    op.create_index('ix_site_pages_user_id', 'site_pages', ['user_id'])


def downgrade() -> None:
    op.drop_index('ix_site_pages_user_id', table_name='site_pages')
    op.drop_index('ix_site_pages_organization_id', table_name='site_pages')
    op.drop_table('site_pages')
