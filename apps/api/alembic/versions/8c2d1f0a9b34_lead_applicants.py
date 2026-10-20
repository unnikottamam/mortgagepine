"""lead applicants: multiple people per lead

Revision ID: 8c2d1f0a9b34
Revises: 7a1c9e4b2f08
Create Date: 2026-10-20 16:30:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = '8c2d1f0a9b34'
down_revision: str | None = '7a1c9e4b2f08'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        'lead_applicants',
        sa.Column('id', sa.String(), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('email', sa.String(), nullable=True),
        sa.Column('phone', sa.String(), nullable=True),
        sa.Column('order', sa.Integer(), nullable=False, server_default='1'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column('organization_id', sa.String(), nullable=False),
        sa.Column('lead_id', sa.String(), nullable=False),
        sa.ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['lead_id'], ['leads.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(
        op.f('ix_lead_applicants_organization_id'), 'lead_applicants', ['organization_id']
    )
    op.create_index(op.f('ix_lead_applicants_lead_id'), 'lead_applicants', ['lead_id'])


def downgrade() -> None:
    op.drop_index(op.f('ix_lead_applicants_lead_id'), table_name='lead_applicants')
    op.drop_index(op.f('ix_lead_applicants_organization_id'), table_name='lead_applicants')
    op.drop_table('lead_applicants')
