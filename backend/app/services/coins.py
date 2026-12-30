"""Coins, referrals and timed Pro access. Every balance change goes through the ledger."""

from __future__ import annotations

import hashlib
import hmac
import re
import secrets
from datetime import UTC, datetime, timedelta
from functools import lru_cache
from uuid import UUID

from sqlalchemy import func, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import CoinEntry, PendingReferral, Referral, RewardClaim, User, UserAuthAccount, Wallet
from app.services.metering import request_referral
from app.services.transcription import TranscriptionError

SIGNUP_BONUS = 5
REFERRAL_BONUS = 10
REFERRAL_DAYS = 3
REDEEM_COST = 50
REDEEM_DAYS = 7
REDEEM_PER_MONTH = 2
TRIAL_DAYS = 30
# A referral can only be attached to a freshly created account.
ATTACH_WINDOW = timedelta(days=1)
BOT_ATTACH_WINDOW = timedelta(days=7)
PENDING_TTL = timedelta(days=30)
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
CODE_PATTERN = re.compile(r"^[A-Z0-9]{6,16}$")


class CoinError(TranscriptionError):
    pass


def now() -> datetime:
    return datetime.now(UTC)


def new_code() -> str:
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(10))


def normalize_code(code: str | None) -> str | None:
    value = (code or "").strip().upper()
    return value if CODE_PATTERN.fullmatch(value) else None


def normalize_email(email: str) -> str:
    local, _, domain = email.strip().lower().rpartition("@")
    local = local.split("+", 1)[0] or local
    if domain in {"gmail.com", "googlemail.com"}:
        local, domain = local.replace(".", ""), "gmail.com"
    return f"{local}@{domain}"


@lru_cache(maxsize=4)
def _identity_key(secret: str) -> bytes:
    # Domain-separated from token signing. Rotating JWT_SECRET orphans claims of deleted accounts.
    return hmac.new(secret.encode(), b"leo:reward-claims:v1", hashlib.sha256).digest()


def identity_hash(kind: str, value: str) -> str:
    key = _identity_key(get_settings().jwt_secret)
    return hmac.new(key, f"{kind}:{value}".encode(), hashlib.sha256).hexdigest()


def identities(db: Session, user: User) -> set[str]:
    found = set()
    if user.email:
        found.add(identity_hash("email", normalize_email(user.email)))
    if user.telegram_id is not None:
        found.add(identity_hash("telegram", str(user.telegram_id)))
    for provider, subject in db.execute(
        select(UserAuthAccount.provider, UserAuthAccount.provider_user_id).where(UserAuthAccount.user_id == user.id)
    ):
        found.add(identity_hash(provider, subject))
    return found


def _claims(db: Session, kind: str, hashes: set[str]) -> list[RewardClaim]:
    if not hashes:
        return []
    return db.query(RewardClaim).filter(RewardClaim.kind == kind, RewardClaim.identity_hash.in_(hashes)).all()


def _claim(db: Session, kind: str, hashes: set[str], user_id: UUID) -> None:
    for value in sorted(hashes):
        db.execute(
            insert(RewardClaim).values(kind=kind, identity_hash=value, user_id=user_id).on_conflict_do_nothing()
        )


def _lock_claims(db: Session) -> None:
    # Rewards are rare; one lock keeps check-then-claim atomic across users.
    db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended('leo:reward_claims', 0))"))


def _post(db: Session, wallet: Wallet, amount: int, reason: str, key: str, note: str | None = None) -> CoinEntry:
    """Apply one ledger entry to a locked wallet."""
    wallet.balance += amount
    entry = CoinEntry(
        user_id=wallet.user_id,
        amount=amount,
        balance_after=wallet.balance,
        reason=reason,
        note=note,
        idempotency_key=key,
        created_at=now(),
    )
    db.add(entry)
    db.flush()
    return entry


def _lock(db: Session, user_id: UUID) -> Wallet:
    return db.query(Wallet).filter(Wallet.user_id == user_id).with_for_update().populate_existing().one()


def _existing(db: Session, key: str) -> CoinEntry | None:
    return db.query(CoinEntry).filter(CoinEntry.idempotency_key == key).one_or_none()


def ensure_wallet(db: Session, user: User) -> Wallet:
    """Create the wallet once. A known identity gets neither the trial nor the bonus. Commits on create."""
    wallet = db.get(Wallet, user.id)
    if wallet is not None:
        return wallet
    _lock_claims(db)
    created = db.execute(
        insert(Wallet)
        .values(user_id=user.id, balance=0, referral_code=new_code())
        .on_conflict_do_nothing(index_elements=["user_id"])
        .returning(Wallet.user_id)
    ).scalar_one_or_none()
    wallet = _lock(db, user.id)
    if created is not None:
        hashes = identities(db, user)
        # Claims this same account recorded before its wallet existed do not count against it.
        if hashes and all(claim.user_id == user.id for claim in _claims(db, "signup", hashes)):
            wallet.pro_until = now() + timedelta(days=TRIAL_DAYS)
            _post(db, wallet, SIGNUP_BONUS, "signup", f"signup:{user.id}")
        _claim(db, "signup", hashes, user.id)
    db.commit()
    return wallet


def is_pro(user: User, wallet: Wallet | None) -> bool:
    return user.plan == "pro" or bool(wallet and wallet.pro_until and wallet.pro_until > now())


def _inviter_for(db: Session, code: str | None) -> User | None:
    value = normalize_code(code)
    if value is None:
        return None
    inviter = db.query(User).join(Wallet, Wallet.user_id == User.id).filter(Wallet.referral_code == value).one_or_none()
    return inviter if inviter is not None and inviter.blocked_at is None else None


def _abuse(db: Session, inviter: User, invitee: User, hashes: set[str]) -> str | None:
    known = identities(db, inviter) | {
        row[0] for row in db.execute(select(RewardClaim.identity_hash).where(RewardClaim.user_id == inviter.id))
    }
    if inviter.id == invitee.id or hashes & known:
        return "self_referral"
    if any(claim.user_id != invitee.id for claim in _claims(db, "referral", hashes)):
        return "repeat_identity"
    # An alias of an account that already exists is the same person.
    if any(claim.user_id != invitee.id for claim in _claims(db, "signup", hashes)):
        return "repeat_identity"
    return None


def attach_referral(db: Session, invitee: User, inviter: User | None, source: str) -> Referral | None:
    if inviter is None or inviter.id == invitee.id:
        return None
    window = BOT_ATTACH_WINDOW if source == "telegram" else ATTACH_WINDOW
    if now() - invitee.created_at > window or inviter.created_at >= invitee.created_at:
        return None
    _lock_claims(db)
    if db.query(Referral.id).filter(Referral.invitee_id == invitee.id).first():
        db.commit()
        return None
    hashes = identities(db, invitee)
    problem = _abuse(db, inviter, invitee, hashes)
    referral = Referral(
        inviter_id=inviter.id,
        invitee_id=invitee.id,
        source=source,
        status="rejected" if problem else "pending",
        reject_reason=problem,
        active_days=0,
        created_at=now(),
    )
    db.add(referral)
    if not problem:
        _claim(db, "referral", hashes, invitee.id)
    db.commit()
    return referral


def remember_bot_referral(db: Session, telegram_id: int, code: str) -> str | None:
    """Keep the first valid invite for an unlinked Telegram account. Returns the code in effect."""
    inviter = _inviter_for(db, code)
    if inviter is None:
        return None
    current = now()
    db.query(PendingReferral).filter(PendingReferral.created_at < current - PENDING_TTL).delete(
        synchronize_session=False
    )
    db.execute(
        insert(PendingReferral)
        .values(telegram_id=telegram_id, inviter_id=inviter.id, created_at=current)
        .on_conflict_do_nothing()
    )
    db.commit()
    pending = db.get(PendingReferral, telegram_id)
    return db.get(Wallet, pending.inviter_id).referral_code


def record_activity(db: Session, user: User) -> None:
    referral = (
        db.query(Referral).filter(Referral.invitee_id == user.id, Referral.status == "pending").one_or_none()
    )
    today = now().date()
    if referral is None or (referral.last_active_on and referral.last_active_on >= today):
        return
    _lock_claims(db)
    referral = (
        db.query(Referral).filter(Referral.id == referral.id).with_for_update().populate_existing().one()
    )
    if referral.status != "pending" or (referral.last_active_on and referral.last_active_on >= today):
        db.commit()
        return
    hashes = identities(db, user)
    inviter = db.get(User, referral.inviter_id)
    problem = _abuse(db, inviter, user, hashes)
    if problem:
        referral.status, referral.reject_reason = "rejected", problem
        db.commit()
        return
    _claim(db, "referral", hashes, user.id)
    referral.active_days += 1
    referral.last_active_on = today
    if referral.active_days >= REFERRAL_DAYS:
        if inviter.blocked_at is not None:
            referral.status, referral.reject_reason = "rejected", "inviter_blocked"
        else:
            _post(db, _lock(db, inviter.id), REFERRAL_BONUS, "referral", f"referral:{user.id}")
            referral.status, referral.rewarded_at = "rewarded", now()
    db.commit()


def sync(db: Session, user: User, *, check_identities: bool = False) -> Wallet:
    """Provision the wallet, attach any referral and count today's activity."""
    wallet = ensure_wallet(db, user)
    age = now() - user.created_at
    if user.telegram_id is not None and (check_identities or age <= BOT_ATTACH_WINDOW):
        pending = db.get(PendingReferral, user.telegram_id)
        if pending is not None:
            inviter = db.get(User, pending.inviter_id)
            fresh = now() - pending.created_at <= PENDING_TTL and user.created_at >= pending.created_at
            db.query(PendingReferral).filter(PendingReferral.telegram_id == user.telegram_id).delete(
                synchronize_session=False
            )
            db.expunge(pending)
            db.commit()
            if fresh and inviter is not None and inviter.blocked_at is None:
                attach_referral(db, user, inviter, "telegram")
    code = request_referral.get()
    if code and age <= ATTACH_WINDOW:
        attach_referral(db, user, _inviter_for(db, code), "web")
    if check_identities:
        hashes = identities(db, user)
        if len(_claims(db, "signup", hashes)) < len(hashes):
            claim_identities(db, user)
            db.commit()
    record_activity(db, user)
    return wallet


def claim_identities(db: Session, user: User) -> None:
    """Record every identity of the account. The caller commits.

    Takes no global lock, because callers may already hold the user row.
    """
    db.flush()
    hashes = identities(db, user)
    _claim(db, "signup", hashes, user.id)
    referred = db.query(Referral.id).filter(
        Referral.invitee_id == user.id, Referral.status.in_(("pending", "rewarded"))
    ).first()
    if referred:
        _claim(db, "referral", hashes, user.id)
    if user.telegram_id is not None:
        # Drop a bot invite that can no longer apply, so its raw Telegram id is not kept.
        stale = db.query(PendingReferral).filter(PendingReferral.telegram_id == user.telegram_id)
        if now() - user.created_at <= BOT_ATTACH_WINDOW:
            stale = stale.filter(
                (PendingReferral.created_at > user.created_at) | (PendingReferral.created_at < now() - PENDING_TTL)
            )
        stale.delete(synchronize_session=False)


def _month_start() -> datetime:
    return now().replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def redeemed_this_month(db: Session, user_id: UUID) -> int:
    return db.scalar(
        select(func.count(CoinEntry.id)).where(
            CoinEntry.user_id == user_id, CoinEntry.reason == "redeem_pro", CoinEntry.created_at >= _month_start()
        )
    )


def redeem(db: Session, user: User, request_id: str, expected: int | None = None) -> None:
    """Spend coins on Pro days. `expected` is the monthly count the caller saw, which stops double submits."""
    ensure_wallet(db, user)
    wallet = _lock(db, user.id)
    key = f"redeem:{user.id}:{request_id}"
    if _existing(db, key):
        db.commit()
        return
    used = redeemed_this_month(db, user.id)
    error = None
    if user.plan == "pro":
        error = CoinError(409, "already_pro", "Pro is already active on this account")
    elif used >= REDEEM_PER_MONTH:
        error = CoinError(409, "monthly_limit", "You have used both Pro redemptions this month")
    elif expected is not None and expected != used:
        error = CoinError(409, "stale", "Your balance changed. Check it and try again.")
    elif wallet.balance < REDEEM_COST:
        error = CoinError(409, "insufficient_coins", f"You need {REDEEM_COST} coins")
    if error:
        db.rollback()
        raise error
    start = max(now(), wallet.pro_until) if wallet.pro_until else now()
    wallet.pro_until = start + timedelta(days=REDEEM_DAYS)
    _post(db, wallet, -REDEEM_COST, "redeem_pro", key)
    db.commit()


def adjust(db: Session, user: User, amount: int, note: str, request_id: str) -> bool:
    """Manual admin change. Leaves the commit to the caller. Returns False for a replay."""
    ensure_wallet(db, user)
    wallet = _lock(db, user.id)
    key = f"admin:{user.id}:{request_id}"
    if _existing(db, key):
        return False
    if wallet.balance + amount < 0:
        db.rollback()
        raise CoinError(409, "insufficient_coins", "The balance cannot go below zero")
    _post(db, wallet, amount, "admin", key, note)
    return True


def ledger(db: Session, user_id: UUID, limit: int = 50) -> list[dict]:
    rows = (
        db.query(CoinEntry)
        .filter(CoinEntry.user_id == user_id)
        .order_by(CoinEntry.created_at.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": row.id,
            "amount": row.amount,
            "balance_after": row.balance_after,
            "reason": row.reason,
            "note": row.note,
            "created_at": row.created_at,
        }
        for row in rows
    ]


def referral_counts(db: Session, user_id: UUID) -> dict[str, int]:
    counts = dict(
        db.execute(
            select(Referral.status, func.count()).where(Referral.inviter_id == user_id).group_by(Referral.status)
        ).all()
    )
    return {"pending": counts.get("pending", 0), "rewarded": counts.get("rewarded", 0)}
