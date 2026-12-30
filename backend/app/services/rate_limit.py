"""Rate limits for account security, shared by every API instance through PostgreSQL.

No dedicated table exists and Redis is optional, so attempts are stored in the
negative id range of `telegram_updates`. Telegram update ids are positive, and
that table already drops old rows. Each key owns a block of ids derived from a
keyed hash, so no email or IP address is stored.
"""

import hashlib
import hmac
import ipaddress
import os
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import Request
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import TelegramUpdate

SLOTS = 1024
RETENTION = timedelta(days=1)


def _block(key: str) -> int:
    digest = hmac.new(get_settings().jwt_secret.encode(), f"rate:{key}".encode(), hashlib.sha256).digest()
    index = int.from_bytes(digest[:6], "big") + 1  # 48 bits; index * SLOTS stays far inside bigint.
    return -index * SLOTS


def _rows(base: int):
    return (TelegramUpdate.update_id >= base, TelegramUpdate.update_id < base + SLOTS)


def hit(db: Session, key: str, limit: int, window: timedelta) -> int:
    """Record one attempt and commit. Return 0 when allowed, else seconds to wait."""
    base = _block(key)
    now = datetime.now(UTC)
    if secrets.randbelow(20) == 0:
        db.execute(
            text(
                "DELETE FROM telegram_updates WHERE update_id IN (SELECT update_id FROM telegram_updates "
                "WHERE update_id < 0 AND created_at < :cutoff LIMIT 500 FOR UPDATE SKIP LOCKED)"
            ),
            {"cutoff": now - RETENTION},
        )
    db.execute(text("SELECT pg_advisory_xact_lock(:lock)"), {"lock": base})
    db.query(TelegramUpdate).filter(*_rows(base), TelegramUpdate.created_at < now - window).delete(
        synchronize_session=False
    )
    rows = db.query(TelegramUpdate.update_id, TelegramUpdate.created_at).filter(*_rows(base)).all()
    if len(rows) >= min(limit, SLOTS):
        oldest = min(created for _, created in rows)
        db.commit()
        return max(1, int((oldest + window - now).total_seconds()) + 1)
    taken = {row_id for row_id, _ in rows}
    slot = next(base + offset for offset in range(SLOTS) if base + offset not in taken)
    db.add(TelegramUpdate(update_id=slot, created_at=now))
    db.commit()
    return 0


def clear(db: Session, key: str) -> None:
    db.query(TelegramUpdate).filter(*_rows(_block(key))).delete(synchronize_session=False)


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
