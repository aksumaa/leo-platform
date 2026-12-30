"""Sliding-window rate limits for account security, shared by every API instance through PostgreSQL."""

import hashlib
import hmac
import ipaddress
import os
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import Request
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import RateLimitEvent


def _hash(key: str) -> str:
    return hmac.new(get_settings().jwt_secret.encode(), f"rate:{key}".encode(), hashlib.sha256).hexdigest()


def hit(db: Session, key: str, limit: int, window: timedelta) -> int:
    """Record one attempt and commit. Return 0 when allowed, else seconds to wait."""
    key_hash = _hash(key)
    now = datetime.now(UTC)
    if secrets.randbelow(20) == 0:
        db.execute(
            text(
                "DELETE FROM rate_limit_events WHERE id IN (SELECT id FROM rate_limit_events "
                "WHERE expires_at <= :now LIMIT 500 FOR UPDATE SKIP LOCKED)"
            ),
            {"now": now},
        )
    db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))"), {"key": key_hash})
    count, oldest = (
        db.query(func.count(RateLimitEvent.id), func.min(RateLimitEvent.expires_at))
        .filter(RateLimitEvent.key_hash == key_hash, RateLimitEvent.expires_at > now)
        .one()
    )
    if count >= limit:
        db.commit()
        return max(1, int((oldest - now).total_seconds()) + 1)
    db.add(RateLimitEvent(key_hash=key_hash, created_at=now, expires_at=now + window))
    db.commit()
    return 0


def clear(db: Session, key: str) -> None:
    db.query(RateLimitEvent).filter(RateLimitEvent.key_hash == _hash(key)).delete(synchronize_session=False)


def refund(db: Session, key: str) -> None:
    """Take back the newest attempt for this key. The caller commits."""
    db.execute(
        text(
            "DELETE FROM rate_limit_events WHERE id = (SELECT id FROM rate_limit_events "
            "WHERE key_hash = :key ORDER BY created_at DESC LIMIT 1 FOR UPDATE SKIP LOCKED)"
        ),
        {"key": _hash(key)},
    )


def client_ip(request: Request) -> str:
    value = request.client.host if request.client else "unknown"
    if os.getenv("VERCEL"):
        # Vercel overwrites these headers, so clients cannot forge them.
        forwarded = request.headers.get("x-vercel-forwarded-for") or request.headers.get("x-real-ip") or ""
        value = forwarded.split(",")[0].strip() or value
    try:
        address = ipaddress.ip_address(value)
    except ValueError:
        return value
    if address.version == 6:
        # One IPv6 customer usually controls a whole /64.
        return str(ipaddress.ip_network(f"{address}/64", strict=False))
    return str(address)


def consume(db: Session, key: str) -> bool:
    """Remove one live entry for this key and commit. True for exactly one caller."""
    removed = (
        db.query(RateLimitEvent)
        .filter(RateLimitEvent.key_hash == _hash(key), RateLimitEvent.expires_at > datetime.now(UTC))
        .delete(synchronize_session=False)
    )
    db.commit()
    return removed == 1
