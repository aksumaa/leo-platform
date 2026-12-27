"""store what each user uses LEO for

Revision ID: f6c1d8b4a392
Revises: e3b9c5a7d218
Create Date: 2026-12-27 17:00:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "f6c1d8b4a392"
down_revision: Union[str, Sequence[str], None] = "e3b9c5a7d218"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("purpose", sa.String(length=16), server_default="both", nullable=False))
    op.create_check_constraint("ck_users_purpose", "users", "purpose IN ('memories', 'study', 'both')")


def downgrade() -> None:
    op.drop_constraint("ck_users_purpose", "users", type_="check")
    op.drop_column("users", "purpose")
