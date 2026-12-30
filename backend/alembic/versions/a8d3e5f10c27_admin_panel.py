"""admin panel: plan, blocking, activity, usage events, admin sessions and audit log

Revision ID: a8d3e5f10c27
Revises: f6c1d8b4a392
Create Date: 2026-12-30 13:00:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "a8d3e5f10c27"
down_revision: Union[str, Sequence[str], None] = "f6c1d8b4a392"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _created() -> sa.Column:
    return sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False)


def upgrade() -> None:
    op.add_column("users", sa.Column("plan", sa.String(length=16), server_default="free", nullable=False))
    op.create_check_constraint("ck_users_plan", "users", "plan IN ('free', 'pro')")
    op.add_column("users", sa.Column("blocked_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("users", sa.Column("last_active_at", sa.DateTime(timezone=True), nullable=True))
    op.execute(
        """
        UPDATE users SET last_active_at = GREATEST(
            users.created_at,
            (SELECT MAX(created_at) FROM refresh_tokens WHERE refresh_tokens.user_id = users.id),
            (SELECT MAX(updated_at) FROM thoughts WHERE thoughts.user_id = users.id)
        )
        """
    )

    op.create_table(
        "usage_events",
        sa.Column("id", sa.UUID(), primary_key=True),
        sa.Column("user_id", sa.UUID(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("feature", sa.String(length=32), nullable=False),
        sa.Column("model", sa.String(length=120), nullable=True),
        sa.Column("input_tokens", sa.Integer(), server_default="0", nullable=False),
        sa.Column("output_tokens", sa.Integer(), server_default="0", nullable=False),
        sa.Column("audio_seconds", sa.Float(), server_default="0", nullable=False),
        sa.Column("cost_usd", sa.Float(), nullable=True),
        _created(),
    )
    op.create_index("ix_usage_events_user_created", "usage_events", ["user_id", "created_at"])

    op.create_table(
        "admin_state",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=False),
        sa.Column("failed_attempts", sa.Integer(), server_default="0", nullable=False),
        sa.Column("window_started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("locked_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_totp_step", sa.BigInteger(), server_default="0", nullable=False),
        sa.CheckConstraint("id = 1", name="ck_admin_state_single"),
    )
    op.create_table(
        "admin_sessions",
        sa.Column("id", sa.UUID(), primary_key=True),
        sa.Column("token_hash", sa.String(length=64), nullable=False, unique=True),
        sa.Column("credentials_tag", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        _created(),
    )
    op.create_table(
        "admin_audit_log",
        sa.Column("id", sa.UUID(), primary_key=True),
        sa.Column("action", sa.String(length=32), nullable=False),
        sa.Column("target_user_id", sa.UUID(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        _created(),
    )
    op.create_index("ix_admin_audit_log_created_at", "admin_audit_log", ["created_at"])


def downgrade() -> None:
    for table in ("admin_audit_log", "admin_sessions", "admin_state", "usage_events"):
        op.drop_table(table)
    op.drop_column("users", "last_active_at")
    op.drop_column("users", "blocked_at")
    op.drop_constraint("ck_users_plan", "users", type_="check")
    op.drop_column("users", "plan")
