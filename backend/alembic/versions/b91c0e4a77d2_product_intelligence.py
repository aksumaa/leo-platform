"""password reset, library privacy, embeddings kind, book versions, knowledge links

Revision ID: b91c0e4a77d2
Revises: 7c2a91e4b810
Create Date: 2026-12-26 01:20:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "b91c0e4a77d2"
down_revision: Union[str, Sequence[str], None] = "7c2a91e4b810"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "password_reset_tokens",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash"),
    )
    op.create_index("ix_password_reset_tokens_user_id", "password_reset_tokens", ["user_id"])

    op.add_column("libraries", sa.Column("visibility", sa.String(length=16), nullable=False, server_default="private"))
    op.add_column("thoughts", sa.Column("embedding_kind", sa.String(length=32), nullable=True))
    op.add_column("chapters", sa.Column("parent_id", sa.UUID(), nullable=True))
    op.create_foreign_key("fk_chapters_parent_id", "chapters", "chapters", ["parent_id"], ["id"], ondelete="SET NULL")

    op.add_column("ai_messages", sa.Column("kind", sa.String(length=32), nullable=False, server_default="message"))
    op.add_column("ai_messages", sa.Column("sources", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")))

    op.create_table(
        "chapter_versions",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("chapter_id", sa.UUID(), nullable=False),
        sa.Column("title", sa.String(length=300), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["chapter_id"], ["chapters.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_chapter_versions_chapter_id", "chapter_versions", ["chapter_id"])

    op.create_table(
        "knowledge_links",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("source_type", sa.String(length=32), nullable=False),
        sa.Column("source_id", sa.UUID(), nullable=False),
        sa.Column("target_type", sa.String(length=32), nullable=False),
        sa.Column("target_id", sa.UUID(), nullable=False),
        sa.Column("relation", sa.String(length=80), nullable=False),
        sa.Column("origin", sa.String(length=16), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "source_type", "source_id", "target_type", "target_id", name="uq_knowledge_links_pair"),
    )
    op.create_index("ix_knowledge_links_user_id", "knowledge_links", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_knowledge_links_user_id", table_name="knowledge_links")
    op.drop_table("knowledge_links")
    op.drop_index("ix_chapter_versions_chapter_id", table_name="chapter_versions")
    op.drop_table("chapter_versions")
    op.drop_column("ai_messages", "sources")
    op.drop_column("ai_messages", "kind")
    op.drop_constraint("fk_chapters_parent_id", "chapters", type_="foreignkey")
    op.drop_column("chapters", "parent_id")
    op.drop_column("thoughts", "embedding_kind")
    op.drop_column("libraries", "visibility")
    op.drop_index("ix_password_reset_tokens_user_id", table_name="password_reset_tokens")
    op.drop_table("password_reset_tokens")
