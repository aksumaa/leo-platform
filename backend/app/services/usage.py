"""Per-user plan limits for AI, transcription and storage, stored in PostgreSQL."""

from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import func, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Document, TranscriptionUsage, User
from app.services import coins
from app.services.transcription import TranscriptionError

ASSISTANT = "assistant"
TRANSCRIPTION = "transcription"
STORAGE = "storage"
MB = 1024 * 1024

PLAN_LIMITS = {
    "free": {ASSISTANT: 3, TRANSCRIPTION: 3, STORAGE: 100 * MB},
    "pro": {ASSISTANT: 20, TRANSCRIPTION: 30, STORAGE: 2048 * MB},
}

LIMIT_MESSAGES = {
    ASSISTANT: "You have reached your daily limit of {limit} AI assistant requests. It resets at 00:00 UTC.",
    TRANSCRIPTION: "You have reached your daily limit of {limit} transcriptions. It resets at 00:00 UTC.",
}


class DailyLimitReached(TranscriptionError):
    def __init__(self, feature: str, limit: int, retry_after: int) -> None:
        super().__init__(
            429, "daily_limit", LIMIT_MESSAGES[feature].format(limit=limit), {"Retry-After": str(retry_after)}
        )
        self.feature = feature
        self.limit = limit


class StorageLimitReached(TranscriptionError):
    def __init__(self, limit: int) -> None:
        super().__init__(413, "storage_limit", f"Your storage is full ({limit // MB} MB). Delete files to free space.")
        self.limit = limit


def plan_of(db: Session, user_id: UUID) -> str:
    user = db.get(User, user_id)
    return "pro" if coins.is_pro(user, coins.ensure_wallet(db, user)) else "free"


def limits_for(db: Session, user_id: UUID) -> dict[str, int]:
    return PLAN_LIMITS[plan_of(db, user_id)]


def storage_used(db: Session, user_id: UUID) -> int:
    return int(db.query(func.coalesce(func.sum(Document.file_size), 0)).filter(Document.user_id == user_id).scalar())


def has_storage(db: Session, user_id: UUID, size: int) -> bool:
    """Check free space. Holds a per-user lock until the caller commits the new document."""
    limit = limits_for(db, user_id)[STORAGE]
    db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))"), {"key": f"storage:{user_id}"})
    return storage_used(db, user_id) + size <= limit


def require_storage(db: Session, user_id: UUID, size: int) -> None:
    if not has_storage(db, user_id, size):
        limit = limits_for(db, user_id)[STORAGE]
        db.rollback()
        raise StorageLimitReached(limit)


def usage_summary(db: Session, user_id: UUID) -> dict:
    limits = limits_for(db, user_id)
    day_start = _day_start(datetime.now(UTC))
    counts = dict(
        db.query(TranscriptionUsage.feature, func.count(TranscriptionUsage.id))
        .filter(TranscriptionUsage.user_id == user_id, TranscriptionUsage.created_at >= day_start)
        .group_by(TranscriptionUsage.feature)
        .all()
    )
    used = {ASSISTANT: counts.get(ASSISTANT, 0), TRANSCRIPTION: counts.get(TRANSCRIPTION, 0), STORAGE: storage_used(db, user_id)}
    return {
        **{name: {"used": used[name], "limit": limits[name], "remaining": max(0, limits[name] - used[name])} for name in used},
        "resets_at": day_start + timedelta(days=1),
    }


def metered(db: Session, user_id: UUID, feature: str, call):
    """Run a provider call against the daily quota and refund it on failure."""
    usage_id = reserve_usage(db, user_id, feature)
    try:
        return call()
    except Exception:
        release_usage(db, usage_id)
        raise


def _day_start(now: datetime) -> datetime:
    return now.astimezone(UTC).replace(hour=0, minute=0, second=0, microsecond=0)


def reserve_usage(db: Session, user_id: UUID, feature: str) -> UUID | None:
    """Record one use for today, or raise when a limit is reached. Commits the session."""
    settings = get_settings()
    limit = limits_for(db, user_id)[feature]
    rate_limit = settings.transcription_rate_limit if feature == TRANSCRIPTION else 0
    window = timedelta(seconds=max(1, settings.transcription_rate_window_seconds))
    if limit <= 0 and rate_limit <= 0:
        return None

    now = datetime.now(UTC)
    day_start = _day_start(now)
    keep_from = min(day_start, now - window) if rate_limit > 0 else day_start
    owned = (TranscriptionUsage.user_id == user_id, TranscriptionUsage.feature == feature)

    # Serialize quota checks for one user and feature across instances.
    db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))"), {"key": f"{feature}:{user_id}"})
    db.query(TranscriptionUsage).filter(*owned, TranscriptionUsage.created_at < keep_from).delete(
        synchronize_session=False
    )

    if limit > 0:
        used = db.query(func.count(TranscriptionUsage.id)).filter(*owned, TranscriptionUsage.created_at >= day_start).scalar()
        if used >= limit:
            db.commit()
            retry_after = max(1, int((day_start + timedelta(days=1) - now).total_seconds()) + 1)
            raise DailyLimitReached(feature, limit, retry_after)

    if rate_limit > 0:
        used, oldest = (
            db.query(func.count(TranscriptionUsage.id), func.min(TranscriptionUsage.created_at))
            .filter(*owned, TranscriptionUsage.created_at >= now - window)
            .one()
        )
        if used >= rate_limit:
            db.commit()
            retry_after = max(1, int((oldest + window - now).total_seconds()) + 1)
            raise TranscriptionError(
                429, "rate_limited", "Too many transcription requests. Try again later.", {"Retry-After": str(retry_after)}
            )

    usage = TranscriptionUsage(user_id=user_id, feature=feature, created_at=now)
    db.add(usage)
    db.commit()
    return usage.id


def release_usage(db: Session, usage_id: UUID | None) -> None:
    """Give back a reserved use when the provider failed."""
    if usage_id is None:
        return
    db.rollback()
    db.query(TranscriptionUsage).filter(TranscriptionUsage.id == usage_id).delete(synchronize_session=False)
    db.commit()
