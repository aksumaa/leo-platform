"""Per-user AI usage limits stored in PostgreSQL."""

from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import func, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import TranscriptionUsage
from app.services.transcription import TranscriptionError

ASSISTANT = "assistant"
TRANSCRIPTION = "transcription"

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


def daily_limit(feature: str) -> int:
    settings = get_settings()
    return settings.assistant_daily_limit if feature == ASSISTANT else settings.transcription_daily_limit


def _day_start(now: datetime) -> datetime:
    return now.astimezone(UTC).replace(hour=0, minute=0, second=0, microsecond=0)


def reserve_usage(db: Session, user_id: UUID, feature: str) -> UUID | None:
    """Record one use for today, or raise when a limit is reached. Commits the session."""
    settings = get_settings()
    limit = daily_limit(feature)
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
