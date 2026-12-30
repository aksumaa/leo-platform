"""coins, referrals and timed Pro; existing users get 5 coins and 30 days of Pro

Revision ID: c4e9a1b7d260
Revises: a8e4f2c6b913
Create Date: 2026-12-30 19:00:00.000000

"""

import hashlib
import hmac
import secrets
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import UUID

from app.core.config import get_settings

revision: str = "c4e9a1b7d260"
down_revision: Union[str, Sequence[str], None] = "a8e4f2c6b913"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _created() -> sa.Column:
    return sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False)


def _user(name: str, **kwargs) -> sa.Column:
    return sa.Column(name, UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, **kwargs)


# Frozen copy of app.services.coins identity hashing.
def _hash(kind: str, value: str) -> str:
    key = hmac.new(get_settings().jwt_secret.encode(), b"leo:reward-claims:v1", hashlib.sha256).digest()
    return hmac.new(key, f"{kind}:{value}".encode(), hashlib.sha256).hexdigest()


def _email(email: str) -> str:
    local, _, domain = email.strip().lower().rpartition("@")
    local = local.split("+", 1)[0] or local
    if domain in {"gmail.com", "googlemail.com"}:
        local, domain = local.replace(".", ""), "gmail.com"
    return f"{local}@{domain}"


def upgrade() -> None:
    op.create_table(
        "wallets",
        _user("user_id", primary_key=True),
        sa.Column("balance", sa.Integer(), server_default="0", nullable=False),
        sa.Column("referral_code", sa.String(16), nullable=False, unique=True),
        sa.Column("pro_until", sa.DateTime(timezone=True), nullable=True),
        _created(),
        sa.CheckConstraint("balance >= 0", name="ck_wallets_balance"),
    )
    op.create_table(
        "coin_ledger",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        _user("user_id"),
        sa.Column("amount", sa.Integer(), nullable=False),
        sa.Column("balance_after", sa.Integer(), nullable=False),
        sa.Column("reason", sa.String(32), nullable=False),
        sa.Column("note", sa.String(300), nullable=True),
        sa.Column("idempotency_key", sa.String(160), nullable=False),
        _created(),
        sa.UniqueConstraint("idempotency_key", name="uq_coin_ledger_key"),
    )
    op.create_index("ix_coin_ledger_user_created", "coin_ledger", ["user_id", "created_at"])
    op.create_table(
        "reward_claims",
        sa.Column("kind", sa.String(16), primary_key=True),
        sa.Column("identity_hash", sa.String(64), primary_key=True),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        _created(),
    )
    op.create_index("ix_reward_claims_user_id", "reward_claims", ["user_id"])
    op.create_table(
        "referrals",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        _user("inviter_id"),
        _user("invitee_id"),
        sa.Column("source", sa.String(16), nullable=False),
        sa.Column("status", sa.String(16), server_default="pending", nullable=False),
        sa.Column("reject_reason", sa.String(32), nullable=True),
        sa.Column("active_days", sa.Integer(), server_default="0", nullable=False),
        sa.Column("last_active_on", sa.Date(), nullable=True),
        _created(),
        sa.Column("rewarded_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("invitee_id", name="uq_referrals_invitee"),
        sa.CheckConstraint("status IN ('pending', 'rewarded', 'rejected')", name="ck_referrals_status"),
        sa.CheckConstraint("inviter_id <> invitee_id", name="ck_referrals_not_self"),
    )
    op.create_index("ix_referrals_inviter_id", "referrals", ["inviter_id"])
    op.create_table(
        "pending_referrals",
        sa.Column("telegram_id", sa.BigInteger(), primary_key=True, autoincrement=False),
        _user("inviter_id"),
        _created(),
    )

    bind = op.get_bind()
    users = bind.execute(sa.text("SELECT id, email, telegram_id FROM users ORDER BY created_at, id")).all()
    accounts: dict = {}
    for user_id, provider, subject in bind.execute(
        sa.text("SELECT user_id, provider, provider_user_id FROM user_auth_accounts")
    ):
        accounts.setdefault(user_id, []).append(_hash(provider, subject))
    # Every pre-launch account gets the bonus and trial, even when two share an email alias.
    for user_id, email, telegram_id in users:
        code = "".join(secrets.choice(ALPHABET) for _ in range(10))
        bind.execute(
            sa.text(
                "INSERT INTO wallets (user_id, balance, referral_code, pro_until) "
                "VALUES (:u, 5, :c, now() + interval '30 days')"
            ),
            {"u": user_id, "c": code},
        )
        bind.execute(
            sa.text(
                "INSERT INTO coin_ledger (id, user_id, amount, balance_after, reason, idempotency_key) "
                "VALUES (gen_random_uuid(), :u, 5, 5, 'signup', :k)"
            ),
            {"u": user_id, "k": f"signup:{user_id}"},
        )
        hashes = list(accounts.get(user_id, []))
        if email:
            hashes.append(_hash("email", _email(email)))
        if telegram_id is not None:
            hashes.append(_hash("telegram", str(telegram_id)))
        for value in hashes:
            bind.execute(
                sa.text(
                    "INSERT INTO reward_claims (kind, identity_hash, user_id) VALUES ('signup', :h, :u) "
                    "ON CONFLICT DO NOTHING"
                ),
                {"h": value, "u": user_id},
            )


def downgrade() -> None:
    for table in ("pending_referrals", "referrals", "reward_claims", "coin_ledger", "wallets"):
        op.drop_table(table)
