"""agent data-visibility policy + deal owner

Adds organizations.agent_data_scope ('own'|'org') and deals.owner_id (the owning
agent, backfilled from the primary contact's owner), so agent-level visibility
can extend to contacts/deals/meetings — gated by the brokerage policy.

Revision ID: a2c5e8f1b347
Revises: f1a3d7b9c204
Create Date: 2026-10-21 12:30:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = 'a2c5e8f1b347'
down_revision: str | None = 'f1a3d7b9c204'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        'organizations',
        sa.Column('agent_data_scope', sa.String(), nullable=False, server_default='own'),
    )
    op.add_column('deals', sa.Column('owner_id', sa.String(), nullable=True))
    op.create_foreign_key(
        'fk_deals_owner_id_users', 'deals', 'users', ['owner_id'], ['id']
    )
    # Backfill the owner from the deal's primary contact.
    op.execute(
        "UPDATE deals SET owner_id = c.owner_id "
        "FROM contacts c WHERE c.id = deals.contact_id AND deals.owner_id IS NULL"
    )


def downgrade() -> None:
    op.drop_constraint('fk_deals_owner_id_users', 'deals', type_='foreignkey')
    op.drop_column('deals', 'owner_id')
    op.drop_column('organizations', 'agent_data_scope')
