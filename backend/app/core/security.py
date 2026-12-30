import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta
from uuid import UUID

from jose import JWTError, jwt
from pwdlib import PasswordHash

from app.core.config import get_settings

password_hash = PasswordHash.recommended()
settings = get_settings()


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    return password_hash.verify(password, hashed)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def password_tag(user_id: UUID, hashed: str | None) -> str:
    """Changes whenever the password changes, which ends access tokens issued before."""
    message = f"session:{user_id}:{hashed or ''}".encode()
    return hmac.new(settings.jwt_secret.encode(), message, hashlib.sha256).hexdigest()[:32]


def create_access_token(user_id: UUID, hashed: str | None = None) -> str:
    expires = datetime.now(UTC) + timedelta(minutes=settings.access_token_minutes)
    payload = {"sub": str(user_id), "type": "access", "exp": expires, "pwd": password_tag(user_id, hashed)}
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> UUID:
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except JWTError as exc:
        raise ValueError("Invalid token") from exc
    if payload.get("type") != "access" or not payload.get("sub"):
        raise ValueError("Invalid token")
    return UUID(payload["sub"])


def access_token_matches(token: str, user_id: UUID, hashed: str | None) -> bool:
    """Tokens without a tag are refused; the client then renews them with its refresh token."""
    try:
        tag = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm]).get("pwd")
    except JWTError:
        return False
    return isinstance(tag, str) and hmac.compare_digest(tag, password_tag(user_id, hashed))


def create_refresh_token(days: int | None = None) -> tuple[str, str, datetime]:
    raw = secrets.token_urlsafe(48)
    expires = datetime.now(UTC) + timedelta(days=days or settings.refresh_token_days)
    return raw, hash_token(raw), expires
