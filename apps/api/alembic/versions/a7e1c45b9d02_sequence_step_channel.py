"""sequence step channel (EMAIL/SMS)

Adds a delivery channel to drip-sequence steps so a step can send an SMS
(Twilio) instead of an email. Defaults to EMAIL for existing steps.

Revision ID: a7e1c45b9d02
Revises: f5d2a9c13e87
Create Date: 2026-10-23 17:00:00.000000
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = 'a7e1c45b9d02'
down_revision: str | None = 'f5d2a9c13e87'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        'sequence_steps',
        sa.Column('channel', sa.String(), nullable=False, server_default='EMAIL'),
    )


def downgrade() -> None:
    op.drop_column('sequence_steps', 'channel')
