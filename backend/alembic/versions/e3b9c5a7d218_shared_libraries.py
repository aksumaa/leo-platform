"""shared libraries, invites, likes, saves and reports

Revision ID: e3b9c5a7d218
Revises: d7a2f6c1e904
Create Date: 2026-12-27 16:00:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "e3b9c5a7d218"
down_revision: Union[str, Sequence[str], None] = "d7a2f6c1e904"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _created() -> sa.Column:
    return sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False)


def _fk(column: str, table: str) -> sa.ForeignKeyConstraint:
    return sa.ForeignKeyConstraint([column], [f"{table}.id"], ondelete="CASCADE")


def _reaction(name: str) -> None:
    op.create_table(
        name,
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("library_id", sa.UUID(), nullable=True),
        sa.Column("thought_id", sa.UUID(), nullable=True),
        _created(),
        sa.CheckConstraint("(library_id IS NULL) <> (thought_id IS NULL)", name=f"ck_{name}_target"),
        _fk("user_id", "users"),
        _fk("library_id", "libraries"),
        _fk("thought_id", "thoughts"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "library_id", name=f"uq_{name}_library"),
        sa.UniqueConstraint("user_id", "thought_id", name=f"uq_{name}_thought"),
    )
    op.create_index(f"ix_{name}_library_id", name, ["library_id"])
    op.create_index(f"ix_{name}_thought_id", name, ["thought_id"])


def upgrade() -> None:
    op.create_index("ix_libraries_visibility", "libraries", ["visibility"])

    op.create_table(
        "library_members",
        sa.Column("library_id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("role", sa.String(length=16), nullable=False),
        _created(),
        sa.CheckConstraint("role IN ('viewer', 'editor')", name="ck_library_members_role"),
        _fk("library_id", "libraries"),
        _fk("user_id", "users"),
        sa.PrimaryKeyConstraint("library_id", "user_id"),
    )
    op.create_index("ix_library_members_user_id", "library_members", ["user_id"])

    op.create_table(
        "library_invites",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("library_id", sa.UUID(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("role", sa.String(length=16), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        _created(),
        sa.CheckConstraint("role IN ('viewer', 'editor')", name="ck_library_invites_role"),
        _fk("library_id", "libraries"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash", name="uq_library_invites_token_hash"),
    )
    op.create_index("ix_library_invites_library_id", "library_invites", ["library_id"])

    op.create_table(
        "library_blocks",
        sa.Column("library_id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        _created(),
        _fk("library_id", "libraries"),
        _fk("user_id", "users"),
        sa.PrimaryKeyConstraint("library_id", "user_id"),
    )
    op.create_index("ix_library_blocks_user_id", "library_blocks", ["user_id"])

    _reaction("content_likes")
    _reaction("content_saves")

    op.create_table(
        "library_reports",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("library_id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        _created(),
        _fk("library_id", "libraries"),
        _fk("user_id", "users"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("library_id", "user_id", name="uq_library_reports_user"),
    )
    op.create_index("ix_library_reports_user_id", "library_reports", ["user_id"])


def downgrade() -> None:
    op.drop_table("library_reports")
    op.drop_table("content_saves")
    op.drop_table("content_likes")
    op.drop_table("library_blocks")
    op.drop_table("library_invites")
    op.drop_table("library_members")
    op.execute("UPDATE libraries SET visibility = 'private' WHERE visibility IN ('selected', 'public')")
    op.drop_index("ix_libraries_visibility", table_name="libraries")
