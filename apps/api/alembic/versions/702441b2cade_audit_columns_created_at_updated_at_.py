"""audit columns: created_at/updated_at/created_by/updated_by on all tables

Adds the AuditMixin columns to every domain table (not audit_logs, which is the
immutable trail itself). created_by_id / updated_by_id are nullable FKs to users
(SET NULL on delete) — public/system writes leave them NULL.

Revision ID: 702441b2cade
Revises: a1b7c4e9d220
Create Date: 2026-10-20 15:03:32.076762
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = '702441b2cade'
down_revision: str | None = 'a1b7c4e9d220'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Every domain table (audit_logs excluded — it carries actor_id/actor_email).
TABLES = [
    'activities', 'availability_blocks', 'checklist_items', 'contacts',
    'deal_applicants', 'deals', 'documents', 'email_templates', 'landing_pages',
    'lead_applicants', 'leads', 'meeting_attendees', 'meetings', 'organizations',
    'sequence_enrollments', 'sequence_steps', 'sequences', 'tasks', 'users',
]
# Tables that didn't already have a created_at column.
NEEDS_CREATED_AT = {'meeting_attendees', 'sequence_steps'}


def upgrade() -> None:
    for t in TABLES:
        if t in NEEDS_CREATED_AT:
            op.add_column(
                t,
                sa.Column('created_at', sa.DateTime(timezone=True),
                          server_default=sa.text('now()'), nullable=False),
            )
        op.add_column(
            t,
            sa.Column('updated_at', sa.DateTime(timezone=True),
                      server_default=sa.text('now()'), nullable=False),
        )
        op.add_column(t, sa.Column('created_by_id', sa.String(), nullable=True))
        op.add_column(t, sa.Column('updated_by_id', sa.String(), nullable=True))
        op.create_foreign_key(
            f'fk_{t}_created_by', t, 'users', ['created_by_id'], ['id'], ondelete='SET NULL'
        )
        op.create_foreign_key(
            f'fk_{t}_updated_by', t, 'users', ['updated_by_id'], ['id'], ondelete='SET NULL'
        )


def downgrade() -> None:
    for t in TABLES:
        op.drop_constraint(f'fk_{t}_updated_by', t, type_='foreignkey')
        op.drop_constraint(f'fk_{t}_created_by', t, type_='foreignkey')
        op.drop_column(t, 'updated_by_id')
        op.drop_column(t, 'created_by_id')
        op.drop_column(t, 'updated_at')
        if t in NEEDS_CREATED_AT:
            op.drop_column(t, 'created_at')
