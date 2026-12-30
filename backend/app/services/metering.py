"""Collect per-request usage and estimated AI cost for the admin panel. Never stores content."""

from __future__ import annotations

import io
import logging
import re
import wave
from contextvars import ContextVar
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import update
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.models import UsageEvent, User

# Referral code sent by the web client with the current request.
request_referral: ContextVar[str | None] = ContextVar("leo_referral", default=None)

logger = logging.getLogger("leo.metering")

ACTIVITY_INTERVAL = timedelta(minutes=5)
AI_FEATURES = ("assistant", "studio", "transcription", "embedding")

# USD per 1M tokens (input, output), standard OpenAI list prices.
TOKEN_PRICES = {
    "gpt-6-luna": (0.10, 0.50),
    "gpt-4.1": (2.00, 8.00),
    "gpt-4.1-mini": (0.40, 1.60),
    "gpt-4o": (2.50, 10.00),
    "gpt-4o-mini": (0.15, 0.60),
    "text-embedding-3-small": (0.02, 0.0),
    "text-embedding-3-large": (0.13, 0.0),
}
# USD per audio minute.
AUDIO_PRICES = {
    "gpt-transcribe": 0.0045,
    "whisper-1": 0.006,
    "gpt-4o-transcribe": 0.006,
    "gpt-4o-mini-transcribe": 0.003,
}


@dataclass
class _Collector:
    chat_feature: str = "assistant"
    user_id: UUID | None = None
    bind: object | None = None
    audio_hint: float | None = None
    events: list[dict] = field(default_factory=list)


_current: ContextVar[_Collector | None] = ContextVar("leo_metering", default=None)


def bind_user(db: Session, user: User) -> None:
    """Attribute this request's usage to the user and note their activity."""
    collector = _current.get()
    if collector is not None:
        collector.user_id = user.id
        collector.bind = db.get_bind()
    now = datetime.now(UTC)
    if user.last_active_at is None or now - user.last_active_at > ACTIVITY_INTERVAL:
        db.execute(
            update(User)
            .where(User.id == user.id)
            .values(last_active_at=now, updated_at=User.updated_at)
            .execution_options(synchronize_session=False)
        )
        db.commit()


def _price_key(model: str) -> str:
    name = model.strip().lower().rsplit("/", 1)[-1]
    return re.sub(r"-\d{4}-\d{2}-\d{2}$", "", name)


def _count(value: object) -> int:
    return int(value) if isinstance(value, (int, float)) and not isinstance(value, bool) and value > 0 else 0


def _add(feature: str, **values) -> None:
    collector = _current.get()
    if collector is not None:
        collector.events.append({"feature": feature, **values})


def record_feature(feature: str) -> None:
    _add(feature)


def hint_audio_seconds(seconds: object) -> None:
    collector = _current.get()
    if collector is not None and isinstance(seconds, (int, float)) and seconds > 0:
        collector.audio_hint = float(seconds)


def _token_cost(model: str, tokens_in: int, tokens_out: int) -> float | None:
    price = TOKEN_PRICES.get(_price_key(model))
    if price is None:
        return None
    return (tokens_in * price[0] + tokens_out * price[1]) / 1_000_000


def record_chat(model: str, payload: object) -> None:
    collector = _current.get()
    if collector is None or not isinstance(payload, dict):
        return
    usage = payload.get("usage") if isinstance(payload.get("usage"), dict) else {}
    gemini = payload.get("usageMetadata") if isinstance(payload.get("usageMetadata"), dict) else {}
    tokens_in = _count(usage.get("prompt_tokens") or usage.get("input_tokens") or gemini.get("promptTokenCount"))
    tokens_out = _count(
        usage.get("completion_tokens")
        or usage.get("output_tokens")
        or _count(gemini.get("candidatesTokenCount")) + _count(gemini.get("thoughtsTokenCount"))
    )
    _add(
        collector.chat_feature,
        model=model[:120],
        input_tokens=tokens_in,
        output_tokens=tokens_out,
        cost_usd=_token_cost(model, tokens_in, tokens_out),
    )


def record_embedding(model: str, payload: object, text: str) -> None:
    if _current.get() is None:
        return
    usage = payload.get("usage") if isinstance(payload, dict) and isinstance(payload.get("usage"), dict) else {}
    tokens = _count(usage.get("prompt_tokens") or usage.get("total_tokens")) or max(1, len(text[:8000]) // 4)
    _add("embedding", model=model[:120], input_tokens=tokens, cost_usd=_token_cost(model, tokens, 0))


def _wav_seconds(data: bytes) -> float | None:
    try:
        with wave.open(io.BytesIO(data)) as audio:
            return audio.getnframes() / audio.getframerate()
    except Exception:
        return None


def record_transcription(model: str, payload: dict, content_type: str, data: bytes, text: str) -> None:
    collector = _current.get()
    if collector is None:
        return
    usage = payload.get("usage") if isinstance(payload.get("usage"), dict) else {}
    seconds = payload.get("duration")
    if not isinstance(seconds, (int, float)) or isinstance(seconds, bool):
        seconds = usage.get("seconds") if usage.get("type") == "duration" else None
    if not isinstance(seconds, (int, float)) or isinstance(seconds, bool) or seconds <= 0:
        seconds = collector.audio_hint
    if not seconds and content_type == "audio/wav":
        seconds = _wav_seconds(data)
    if not seconds:
        # About 14 spoken characters per second when nothing reports the length.
        seconds = len(text) / 14
    price = AUDIO_PRICES.get(_price_key(model))
    _add(
        "transcription",
        model=model[:120],
        input_tokens=_count(usage.get("input_tokens")),
        output_tokens=_count(usage.get("output_tokens")),
        audio_seconds=float(seconds),
        cost_usd=None if price is None else seconds / 60 * price,
    )


def _flush(collector: _Collector) -> None:
    try:
        with Session(bind=collector.bind) as db:
            now = datetime.now(UTC)
            db.add_all(UsageEvent(user_id=collector.user_id, created_at=now, **event) for event in collector.events)
            db.commit()
    except Exception as exc:  # Metering must never fail the user's request.
        logger.warning("Could not store usage: %s", type(exc).__name__)


class MeteringMiddleware:
    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        path = scope.get("path", "").rstrip("/")
        collector = _Collector(chat_feature="studio" if "/books/" in path else "assistant")
        if scope.get("method") == "GET":
            for suffix, feature in (("/search", "search"), ("/graph", "graph")):
                if path.endswith(suffix):
                    collector.events.append({"feature": feature})
        token = _current.set(collector)
        referral = dict(scope.get("headers") or []).get(b"x-referral-code", b"")[:32].decode("latin-1")
        referral_token = request_referral.set(referral or None)
        try:
            await self.app(scope, receive, send)
        finally:
            _current.reset(token)
            request_referral.reset(referral_token)
            if collector.events and collector.user_id is not None:
                await run_in_threadpool(_flush, collector)
