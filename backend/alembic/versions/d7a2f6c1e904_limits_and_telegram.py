"""daily AI usage and Telegram bot

Revision ID: d7a2f6c1e904
Revises: c4e8a1d93b57
Create Date: 2026-12-27 15:30:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "d7a2f6c1e904"
down_revision: Union[str, Sequence[str], None] = "c4e8a1d93b57"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "transcription_usage",
        sa.Column("feature", sa.String(length=32), server_default="transcription", nullable=False),
    )
    op.create_index(
        "ix_transcription_usage_user_feature_created", "transcription_usage", ["user_id", "feature", "created_at"]
    )

    op.add_column("users", sa.Column("telegram_id", sa.BigInteger(), nullable=True))
    op.create_unique_constraint("uq_users_telegram_id", "users", ["telegram_id"])

    op.create_table(
        "telegram_chats",
        sa.Column("telegram_id", sa.BigInteger(), autoincrement=False, nullable=False),
        sa.Column("language", sa.String(length=8), nullable=True),
        sa.Column("awaiting_question_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("language IS NULL OR language IN ('uz', 'ru', 'en')", name="ck_telegram_chats_language"),
        sa.PrimaryKeyConstraint("telegram_id"),
    )

    op.create_table(
        "telegram_link_codes",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("code_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("code_hash", name="uq_telegram_link_codes_code_hash"),
    )
    op.create_index("ix_telegram_link_codes_user_id", "telegram_link_codes", ["user_id"])

    op.create_table(
        "telegram_updates",
        sa.Column("update_id", sa.BigInteger(), autoincrement=False, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("update_id"),
    )
    op.create_index("ix_telegram_updates_created_at", "telegram_updates", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_telegram_updates_created_at", table_name="telegram_updates")
    op.drop_table("telegram_updates")
    op.drop_index("ix_telegram_link_codes_user_id", table_name="telegram_link_codes")
    op.drop_table("telegram_link_codes")
    op.drop_table("telegram_chats")
    op.drop_constraint("uq_users_telegram_id", "users", type_="unique")
    op.drop_column("users", "telegram_id")
    op.execute("DELETE FROM transcription_usage WHERE feature <> 'transcription'")
    op.drop_index("ix_transcription_usage_user_feature_created", table_name="transcription_usage")
    op.drop_column("transcription_usage", "feature")
