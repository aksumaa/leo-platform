from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.models import PasswordResetToken
from app.core.database import get_db
from app.core.security import access_token_issued_at, decode_access_token
from app.models import User
from app.services.metering import bind_user

bearer = HTTPBearer(auto_error=False)

# A password change leaves a row with this prefix in password_reset_tokens.
REVOKED_PREFIX = "s:"


def _revoked(db: Session, user_id: UUID, token: str) -> bool:
    revoked_at = (
        db.query(PasswordResetToken.created_at)
        .filter(PasswordResetToken.user_id == user_id, PasswordResetToken.token_hash.startswith(REVOKED_PREFIX))
        .order_by(PasswordResetToken.created_at.desc())
        .limit(1)
        .scalar()
    )
    return revoked_at is not None and access_token_issued_at(token) <= revoked_at


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    try:
        user_id: UUID = decode_access_token(credentials.credentials)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from exc
    user = db.get(User, user_id)
    if user is None or _revoked(db, user.id, credentials.credentials):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")
    if user.blocked_at is not None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account blocked")
    bind_user(db, user)
    return user
