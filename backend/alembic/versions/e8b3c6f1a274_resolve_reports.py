"""let the admin resolve library reports

Revision ID: e8b3c6f1a274
Revises: d2f7a9c4e815
Create Date: 2026-12-31 00:00:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "e8b3c6f1a274"
down_revision: Union[str, Sequence[str], None] = "d2f7a9c4e815"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("library_reports", sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("library_reports", "resolved_at")
