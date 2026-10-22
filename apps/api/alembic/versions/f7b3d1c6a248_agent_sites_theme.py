"""individual agent sites + per-site theme

Adds SiteBlock.user_id (agent-scoped blocks), agent public-site fields on users
(site_slug/headline/about), and a `theme` JSON on organizations + users for
per-site visual design.

Revision ID: f7b3d1c6a248
Revises: e6a2c9d4b715
Create Date: 2026-10-22 14:00:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = 'f7b3d1c6a248'
down_revision: str | None = 'e6a2c9d4b715'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('site_blocks', sa.Column('user_id', sa.String(), nullable=True))
    op.create_foreign_key(
        'fk_site_blocks_user_id_users', 'site_blocks', 'users',
        ['user_id'], ['id'], ondelete='CASCADE',
    )
    op.create_index('ix_site_blocks_user_id', 'site_blocks', ['user_id'])

    op.add_column('users', sa.Column('site_slug', sa.String(), nullable=True))
    op.add_column('users', sa.Column('site_headline', sa.String(), nullable=True))
    op.add_column('users', sa.Column('site_about', sa.Text(), nullable=True))
    op.add_column('users', sa.Column('theme', sa.JSON(), nullable=True))
    op.create_index('ix_users_site_slug', 'users', ['site_slug'])

    op.add_column('organizations', sa.Column('theme', sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column('organizations', 'theme')
    op.drop_index('ix_users_site_slug', table_name='users')
    op.drop_column('users', 'theme')
    op.drop_column('users', 'site_about')
    op.drop_column('users', 'site_headline')
    op.drop_column('users', 'site_slug')
    op.drop_index('ix_site_blocks_user_id', table_name='site_blocks')
    op.drop_constraint('fk_site_blocks_user_id_users', 'site_blocks', type_='foreignkey')
    op.drop_column('site_blocks', 'user_id')
