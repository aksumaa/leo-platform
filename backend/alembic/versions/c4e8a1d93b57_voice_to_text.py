"""voice note metadata and transcription usage

Revision ID: c4e8a1d93b57
Revises: b91c0e4a77d2
Create Date: 2026-12-27 14:00:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "c4e8a1d93b57"
down_revision: Union[str, Sequence[str], None] = "b91c0e4a77d2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("thoughts", sa.Column("detected_language", sa.String(length=16), nullable=True))
    op.add_column("thoughts", sa.Column("source_filename", sa.String(length=300), nullable=True))
    op.create_table(
        "transcription_usage",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_transcription_usage_user_created", "transcription_usage", ["user_id", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_transcription_usage_user_created", table_name="transcription_usage")
    op.drop_table("transcription_usage")
    op.drop_column("thoughts", "source_filename")
    op.drop_column("thoughts", "detected_language")
