"""agent custom domain

Adds users.custom_domain so an agent can point their own domain at their site.

Revision ID: e3c9a7b5f210
Revises: d2b8f6a1e394
Create Date: 2026-10-23 14:00:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = 'e3c9a7b5f210'
down_revision: str | None = 'd2b8f6a1e394'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('users', sa.Column('custom_domain', sa.String(), nullable=True))
    op.create_unique_constraint('uq_users_custom_domain', 'users', ['custom_domain'])


def downgrade() -> None:
    op.drop_constraint('uq_users_custom_domain', 'users', type_='unique')
    op.drop_column('users', 'custom_domain')
