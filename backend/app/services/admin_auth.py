"""Login for the single admin: Google, or a password plus a TOTP code configured in the environment."""

from __future__ import annotations

import base64
import binascii
import hashlib
import hmac
import re
import secrets
import struct
import time
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_token
from app.models import AdminAuditLog, AdminSession, AdminState

MIN_PASSWORD_LENGTH = 16
MIN_TOTP_BYTES = 16
TOTP_PERIOD = 30
SESSION_MINUTES = 60
MAX_FAILURES = 5
LOCK_WINDOW = timedelta(minutes=15)


class AdminError(Exception):
    def __init__(self, status_code: int, code: str, detail: str) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.code = code
        self.detail = detail


def _totp_key() -> bytes | None:
    raw = re.sub(r"[\s-]", "", get_settings().admin_totp_secret).upper().rstrip("=")
    if not re.fullmatch(r"[A-Z2-7]+", raw):
        return None
    try:
        key = base64.b32decode(raw + "=" * (-len(raw) % 8))
    except (binascii.Error, ValueError):
        return None
    return key if len(key) >= MIN_TOTP_BYTES else None


def admin_configured() -> bool:
    settings = get_settings()
    return bool(
        settings.admin_email.strip()
        and len(settings.admin_password) >= MIN_PASSWORD_LENGTH
        and _totp_key() is not None
    )


def require_configured() -> None:
    if not admin_configured():
        raise AdminError(503, "admin_disabled", "The admin panel is not configured")


def totp_code(key: bytes, step: int) -> str:
    digest = hmac.new(key, struct.pack(">Q", step), hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    number = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return f"{number % 1_000_000:06d}"


def _match_step(key: bytes, code: str, after: int) -> int | None:
    code = re.sub(r"\s", "", code)
    if not re.fullmatch(r"[0-9]{6}", code):
        return None
    current = int(time.time()) // TOTP_PERIOD
    for step in (current - 1, current, current + 1):
        if step > after and hmac.compare_digest(totp_code(key, step), code):
            return step
    return None


def _same(left: str, right: str) -> bool:
    return hmac.compare_digest(hashlib.sha256(left.encode()).digest(), hashlib.sha256(right.encode()).digest())


def _credentials_tag() -> str:
    """Changing any admin credential ends existing sessions."""
    settings = get_settings()
    material = "\0".join((settings.admin_email.strip().lower(), settings.admin_password, settings.admin_totp_secret))
    return hmac.new(settings.jwt_secret.encode(), material.encode(), hashlib.sha256).hexdigest()


def audit(db: Session, action: str, target: UUID | None = None) -> None:
    db.add(AdminAuditLog(action=action, target_user_id=target, created_at=datetime.now(UTC)))


def login(db: Session, email: str, password: str, code: str) -> tuple[str, datetime]:
    require_configured()
    settings = get_settings()
    now = datetime.now(UTC)
    db.execute(insert(AdminState).values(id=1).on_conflict_do_nothing())
    state = db.query(AdminState).filter(AdminState.id == 1).with_for_update().one()

    if state.locked_until and state.locked_until > now:
        db.rollback()
        raise AdminError(429, "admin_locked", "Too many failed attempts. Try again later.")
    if state.window_started_at is None or now - state.window_started_at > LOCK_WINDOW or state.locked_until:
        state.failed_attempts = 0
        state.window_started_at = now
        state.locked_until = None

    email_ok = _same(email.strip().lower(), settings.admin_email.strip().lower())
    password_ok = _same(password, settings.admin_password)
    step = _match_step(_totp_key(), code, state.last_totp_step)
    if not (email_ok and password_ok and step is not None):
        state.failed_attempts += 1
        audit(db, "login_failed")
        if state.failed_attempts >= MAX_FAILURES:
            state.locked_until = now + LOCK_WINDOW
            audit(db, "login_locked")
        db.commit()
        raise AdminError(401, "admin_invalid", "Invalid email, password, or code")

    state.failed_attempts = 0
    state.window_started_at = None
    state.last_totp_step = step
    token = secrets.token_urlsafe(48)
    expires = now + timedelta(minutes=SESSION_MINUTES)
    db.query(AdminSession).filter(AdminSession.expires_at <= now).delete(synchronize_session=False)
    db.add(AdminSession(token_hash=hash_token(token), credentials_tag=_credentials_tag(), expires_at=expires))
    audit(db, "login")
    db.commit()
    return token, expires


def find_session(db: Session, token: str | None) -> AdminSession:
    if token and token.startswith("cookie:"):
        token = None
    return _find(db, token)


def _find(db: Session, token: str | None) -> AdminSession:
    require_configured()
    session = (
        db.query(AdminSession).filter(AdminSession.token_hash == hash_token(token)).one_or_none() if token else None
    )
    if (
        session is None
        or session.expires_at <= datetime.now(UTC)
        or not hmac.compare_digest(session.credentials_tag, _credentials_tag())
    ):
        raise AdminError(401, "admin_unauthorized", "Admin sign-in required")
    return session


GOOGLE_SESSION = timedelta(days=7)
# Hashed with a prefix, so a cookie session is never accepted as a bearer token.
_COOKIE_SCOPE = "cookie:"


def google_login(db: Session, verified_email: str | None) -> str | None:
    """Open a 7-day session when Google verified the admin's email. Otherwise record the refusal."""
    require_configured()
    expected = get_settings().admin_email.strip().lower()
    if not verified_email or not _same(verified_email.strip().lower(), expected):
        audit(db, "login_google_failed")
        db.commit()
        return None
    now = datetime.now(UTC)
    token = secrets.token_urlsafe(48)
    db.query(AdminSession).filter(AdminSession.expires_at <= now).delete(synchronize_session=False)
    db.add(
        AdminSession(
            token_hash=hash_token(_COOKIE_SCOPE + token),
            credentials_tag=_credentials_tag(),
            expires_at=now + GOOGLE_SESSION,
        )
    )
    audit(db, "login_google")
    db.commit()
    return token


def find_cookie_session(db: Session, token: str) -> AdminSession:
    return _find(db, _COOKIE_SCOPE + token)
