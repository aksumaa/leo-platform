"""account security: rate limits, re-authentication proofs, session revocation

Revision ID: b5d1e7a3c948
Revises: a8d3e5f10c27
Create Date: 2026-12-30 19:20:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "b5d1e7a3c948"
down_revision: Union[str, Sequence[str], None] = "a8d3e5f10c27"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("sessions_revoked_at", sa.DateTime(timezone=True), nullable=True))
    op.create_table(
        "rate_limit_events",
        sa.Column("id", sa.UUID(), primary_key=True),
        sa.Column("key_hash", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_rate_limit_events_key_expires", "rate_limit_events", ["key_hash", "expires_at"])
    op.create_index("ix_rate_limit_events_expires_at", "rate_limit_events", ["expires_at"])
    op.create_table(
        "reauth_proofs",
        sa.Column("user_id", sa.UUID(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("kind", sa.String(length=16), primary_key=True),
        sa.Column("proof_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("kind IN ('code', 'google')", name="ck_reauth_proofs_kind"),
    )


def downgrade() -> None:
    op.drop_table("reauth_proofs")
    op.drop_table("rate_limit_events")
    op.drop_column("users", "sessions_revoked_at")
