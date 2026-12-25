"""onboarding preferences and dashboard

Revision ID: 7c2a91e4b810
Revises: 046d4566fc32
Create Date: 2026-12-24 16:55:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "7c2a91e4b810"
down_revision: Union[str, Sequence[str], None] = "046d4566fc32"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("onboarding_step", sa.Integer(), nullable=False, server_default="1"))
    op.add_column(
        "users",
        sa.Column("onboarding_preferences", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
    )
    op.execute("UPDATE users SET onboarding_step = 5 WHERE onboarding_complete IS TRUE")
    op.create_table(
        "dashboard_preferences",
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("layout_preferences", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("visible_widgets", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("recent_views", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id"),
    )


def downgrade() -> None:
    op.drop_table("dashboard_preferences")
    op.drop_column("users", "onboarding_preferences")
    op.drop_column("users", "onboarding_step")
