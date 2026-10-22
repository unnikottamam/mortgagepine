"""public-site content blocks (reorderable sections)

Revision ID: d5f1b8e3a942
Revises: c4e9a2b6d731
Create Date: 2026-10-22 10:00:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = 'd5f1b8e3a942'
down_revision: str | None = 'c4e9a2b6d731'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        'site_blocks',
        sa.Column('id', sa.String(), primary_key=True),
        sa.Column('kind', sa.String(), nullable=False),
        sa.Column('position', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('visible', sa.Boolean(), nullable=False, server_default='true'),
        sa.Column('data', sa.JSON(), nullable=False),
        sa.Column('organization_id', sa.String(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('created_by_id', sa.String(), nullable=True),
        sa.Column('updated_by_id', sa.String(), nullable=True),
        sa.ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='CASCADE'),
    )
    op.create_index('ix_site_blocks_organization_id', 'site_blocks', ['organization_id'])
    op.create_index('ix_site_blocks_position', 'site_blocks', ['position'])


def downgrade() -> None:
    op.drop_index('ix_site_blocks_position', table_name='site_blocks')
    op.drop_index('ix_site_blocks_organization_id', table_name='site_blocks')
    op.drop_table('site_blocks')
