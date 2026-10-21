"""brokerage regulatory identity + agent-branding policy

Revision ID: e7c4f0d2a518
Revises: d6b2e8a4c913
Create Date: 2026-10-21 10:00:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = 'e7c4f0d2a518'
down_revision: str | None = 'd6b2e8a4c913'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('organizations', sa.Column('legal_name', sa.String(), nullable=True))
    op.add_column('organizations', sa.Column('license_number', sa.String(), nullable=True))
    op.add_column('organizations', sa.Column('province', sa.String(), nullable=True))
    op.add_column(
        'organizations',
        sa.Column('allow_agent_branding', sa.Boolean(), nullable=False, server_default='true'),
    )


def downgrade() -> None:
    op.drop_column('organizations', 'allow_agent_branding')
    op.drop_column('organizations', 'province')
    op.drop_column('organizations', 'license_number')
    op.drop_column('organizations', 'legal_name')
