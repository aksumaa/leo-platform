"""telegram-only accounts and bot shelves

Revision ID: a8e4f2c6b913
Revises: f6c1d8b4a392
Create Date: 2026-12-27 17:30:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "a8e4f2c6b913"
down_revision: Union[str, Sequence[str], None] = "f6c1d8b4a392"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column("users", "email", existing_type=sa.String(length=320), nullable=True)
    op.add_column("telegram_chats", sa.Column("default_library_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.create_foreign_key(
        "fk_telegram_chats_default_library_id", "telegram_chats", "libraries", ["default_library_id"], ["id"], ondelete="SET NULL"
    )
    op.add_column("telegram_chats", sa.Column("shelf_thought_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.add_column("telegram_chats", sa.Column("shelf_until", sa.DateTime(timezone=True), nullable=True))
    op.create_foreign_key(
        "fk_telegram_chats_shelf_thought_id", "telegram_chats", "thoughts", ["shelf_thought_id"], ["id"], ondelete="SET NULL"
    )
    op.create_table(
        "telegram_shelf_moves",
        sa.Column("thought_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("thoughts.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("library_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("libraries.id", ondelete="CASCADE"), nullable=False),
        sa.Column("previous_library_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("libraries.id", ondelete="SET NULL"), nullable=True),
    )


def downgrade() -> None:
    op.drop_table("telegram_shelf_moves")
    op.drop_constraint("fk_telegram_chats_shelf_thought_id", "telegram_chats", type_="foreignkey")
    op.drop_column("telegram_chats", "shelf_until")
    op.drop_column("telegram_chats", "shelf_thought_id")
    op.drop_constraint("fk_telegram_chats_default_library_id", "telegram_chats", type_="foreignkey")
    op.drop_column("telegram_chats", "default_library_id")
    op.execute("UPDATE users SET email = 'telegram-' || id::text || '@example.invalid' WHERE email IS NULL")
    op.alter_column("users", "email", existing_type=sa.String(length=320), nullable=False)
