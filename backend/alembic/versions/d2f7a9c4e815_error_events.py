"""keep error events beside the admin audit log

Revision ID: d2f7a9c4e815
Revises: b5d1e7a3c948
Create Date: 2026-12-31 00:00:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "d2f7a9c4e815"
down_revision: Union[str, Sequence[str], None] = "b5d1e7a3c948"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("admin_audit_log", sa.Column("detail", sa.String(length=300), nullable=True))


def downgrade() -> None:
    op.drop_column("admin_audit_log", "detail")
