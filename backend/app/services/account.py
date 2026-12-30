"""Password reset, re-authentication and account deletion."""

import hashlib
import hmac
import logging
import secrets
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password, hash_token
from app.deps import REVOKED_PREFIX
from app.models import (
    ContentSave,
    Document,
    KnowledgeLink,
    Library,
    LibraryMember,
    PasswordResetToken,
    RefreshToken,
    TelegramChat,
    TelegramLinkCode,
    Thought,
    User,
    UserAuthAccount,
)
from app.services import mailer, rate_limit, storage, telegram
from app.services.permissions import SHARED_VISIBILITIES

logger = logging.getLogger("leo.account")

RESET_TTL = timedelta(minutes=30)
REAUTH_TTL = timedelta(minutes=10)
DAILY_RESET_EMAILS = 300  # Stays below Gmail's daily sending limit.

# Re-authentication proofs share `password_reset_tokens`. The prefix keeps them apart from reset links.
CODE = "c:"
GOOGLE = "g:"

TELEGRAM_CODE = {
    "en": "Your LEO confirmation code: {code}\nIt expires in 10 minutes. Never share it with anyone.",
    "ru": "Ваш код подтверждения LEO: {code}\nКод действует 10 минут. Никому его не сообщайте.",
    "uz": "LEO tasdiqlash kodingiz: {code}\nKod 10 daqiqa amal qiladi. Uni hech kimga bermang.",
}


class AccountError(Exception):
    def __init__(self, status_code: int, code: str, detail: str, retry_after: int = 0) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.code = code
        self.detail = detail
        self.retry_after = retry_after


def limit(db: Session, key: str, attempts: int, window: timedelta) -> None:
    wait = rate_limit.hit(db, key, attempts, window)
    if wait:
        raise AccountError(429, "rate_limited", "Too many attempts. Try again later.", wait)


def lock_user(db: Session, user_id: UUID) -> User:
    user = db.query(User).filter(User.id == user_id).with_for_update().populate_existing().one_or_none()
    if user is None:
        raise AccountError(404, "not_found", "Account not found")
    return user


def _open_tokens(db: Session, user_id: UUID):
    return db.query(PasswordResetToken).filter(PasswordResetToken.user_id == user_id, PasswordResetToken.used_at.is_(None))


def _proof_hash(kind: str, user_id: UUID, value: str) -> str:
    secret = get_settings().jwt_secret.encode()
    digest = hmac.new(secret, f"{kind}{user_id}:{value}".encode(), hashlib.sha256).hexdigest()
    return kind + digest[: 64 - len(kind)]


def _consume(db: Session, token_hash: str, user_id: UUID | None = None) -> UUID | None:
    """Mark a live token used in one statement, so two requests cannot both use it."""
    now = datetime.now(UTC)
    statement = (
        update(PasswordResetToken)
        .where(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.used_at.is_(None),
            PasswordResetToken.expires_at > now,
        )
        .values(used_at=now)
        .returning(PasswordResetToken.user_id)
        .execution_options(synchronize_session=False)
    )
    if user_id is not None:
        statement = statement.where(PasswordResetToken.user_id == user_id)
    return db.execute(statement).scalar_one_or_none()


def public_url(path: str) -> str:
    return (get_settings().app_public_url.strip().rstrip("/") or "http://localhost:3000") + path


# Password reset


def deliver_reset(bind, email: str, language: str | None) -> None:
    """Runs after the response, so timing does not reveal whether the account exists."""
    try:
        with Session(bind=bind, expire_on_commit=False) as db:
            user = db.query(User).filter(User.email == email).one_or_none()
            if user is None or user.blocked_at is not None:
                return
            if rate_limit.hit(db, "reset:all", DAILY_RESET_EMAILS, timedelta(days=1)):
                logger.error("Daily password reset email limit reached")
                return
            now = datetime.now(UTC)
            db.query(PasswordResetToken).filter(
                PasswordResetToken.user_id == user.id, PasswordResetToken.expires_at < now - timedelta(days=1)
            ).delete(synchronize_session=False)
            raw = secrets.token_urlsafe(32)
            token = PasswordResetToken(user_id=user.id, token_hash=hash_token(raw), expires_at=now + RESET_TTL, created_at=now)
            db.add(token)
            db.commit()
            language = language or user.preferred_language
            # The fragment never reaches server logs or Referer headers.
            link = public_url(f"/reset-password#token={raw}&lang={language}")
            try:
                mailer.send_reset(email, link, language)
            except mailer.MailError:
                db.delete(token)
                db.commit()
                raise
    except mailer.MailError as exc:
        logger.error("Password reset email failed: %s", exc)
    except Exception as exc:
        logger.error("Password reset email failed: %s", type(exc).__name__)


def set_password(db: Session, user: User, password: str) -> None:
    """Store a new password and end every session and pending link. The caller commits."""
    now = datetime.now(UTC)
    user.password_hash = hash_password(password)
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=now)
        .execution_options(synchronize_session=False)
    )
    _open_tokens(db, user.id).update({PasswordResetToken.used_at: now}, synchronize_session=False)
    db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id, PasswordResetToken.token_hash.startswith(REVOKED_PREFIX)
    ).delete(synchronize_session=False)
    # Access tokens issued up to now stop working.
    db.add(
        PasswordResetToken(
            user_id=user.id,
            token_hash=_proof_hash(REVOKED_PREFIX, user.id, secrets.token_hex(16)),
            created_at=now,
            used_at=now,
            expires_at=now + timedelta(days=1),
        )
    )
    db.query(TelegramLinkCode).filter(TelegramLinkCode.user_id == user.id).delete(synchronize_session=False)


def reset_password(db: Session, raw: str, password: str) -> None:
    invalid = AccountError(400, "invalid_token", "This reset link is invalid or has expired")
    token_hash = hash_token(raw)
    user_id = db.query(PasswordResetToken.user_id).filter(PasswordResetToken.token_hash == token_hash).scalar()
    if user_id is None:
        raise invalid
    # Lock the user before the token, in the same order as every other password change.
    user = db.query(User).filter(User.id == user_id).with_for_update().populate_existing().one_or_none()
    if user is None or _consume(db, token_hash) is None:
        db.rollback()
        raise invalid
    if user.blocked_at is not None:
        db.rollback()
        raise AccountError(403, "blocked", "Account blocked")
    set_password(db, user, password)
    db.commit()


# Re-authentication for accounts without a password


def reauth_methods(db: Session, user: User) -> list[str]:
    if user.password_hash:
        return ["password"]
    settings = get_settings()
    methods = []
    has_google = (
        db.query(UserAuthAccount.id).filter(UserAuthAccount.user_id == user.id, UserAuthAccount.provider == "google").first()
        is not None
    )
    if has_google and settings.google_oauth_configured and settings.google_redirect_uri:
        methods.append("google")
    if user.email and mailer.configured():
        methods.append("email")
    # Anyone holding a session can link a Telegram account, so Telegram only counts when nothing else identifies the user.
    if not user.email and not has_google and user.telegram_id is not None and settings.bot_token:
        methods.append("telegram")
    return methods


def _store_proof(db: Session, user_id: UUID, kind: str, value: str) -> None:
    now = datetime.now(UTC)
    db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user_id, PasswordResetToken.token_hash.startswith(kind)
    ).delete(synchronize_session=False)
    db.add(
        PasswordResetToken(
            user_id=user_id, token_hash=_proof_hash(kind, user_id, value), expires_at=now + REAUTH_TTL, created_at=now
        )
    )


def send_code(db: Session, user: User, method: str, language: str | None) -> None:
    if method not in ("email", "telegram") or method not in reauth_methods(db, user):
        raise AccountError(400, "reauth_unavailable", "This confirmation method is not available")
    limit(db, f"code:{user.id}", 5, timedelta(hours=1))
    code = f"{secrets.randbelow(10**6):06d}"
    _store_proof(db, user.id, CODE, code)
    db.commit()
    language = language or user.preferred_language
    try:
        if method == "email":
            mailer.send_code(user.email, code, language)
        else:
            template = TELEGRAM_CODE.get(language, TELEGRAM_CODE["en"])
            telegram.call("sendMessage", {"chat_id": user.telegram_id, "text": template.format(code=code)}, timeout=10)
    except (mailer.MailError, telegram.TelegramError) as exc:
        logger.error("Confirmation code failed: %s", exc)
        _open_tokens(db, user.id).filter(PasswordResetToken.token_hash.startswith(CODE)).delete(synchronize_session=False)
        db.commit()
        raise AccountError(502, "delivery_failed", "The code could not be sent") from None


def store_google_proof(db: Session, user_id: UUID, subject: str) -> str | None:
    linked = (
        db.query(UserAuthAccount.id)
        .filter(
            UserAuthAccount.user_id == user_id,
            UserAuthAccount.provider == "google",
            UserAuthAccount.provider_user_id == subject,
        )
        .first()
    )
    if linked is None:
        return None
    proof = secrets.token_urlsafe(32)
    _store_proof(db, user_id, GOOGLE, proof)
    db.commit()
    return proof


def has_google_proof(db: Session, user_id: UUID, proof: str | None) -> bool:
    if not proof:
        return False
    return (
        _open_tokens(db, user_id)
        .filter(
            PasswordResetToken.token_hash == _proof_hash(GOOGLE, user_id, proof),
            PasswordResetToken.expires_at > datetime.now(UTC),
        )
        .first()
        is not None
    )


def consume_proof(db: Session, user: User, code: str | None, google_proof: str | None) -> None:
    if code:
        if _consume(db, _proof_hash(CODE, user.id, code.strip()), user.id) is None:
            db.rollback()
            raise AccountError(400, "invalid_code", "The code is wrong or has expired")
        return
    if google_proof and _consume(db, _proof_hash(GOOGLE, user.id, google_proof), user.id) is not None:
        return
    db.rollback()
    raise AccountError(400, "reauth_required", "Confirm it is you first")


# Account deletion


def shared_impact(db: Session, user: User) -> dict:
    members = (
        select(func.count()).select_from(LibraryMember).where(LibraryMember.library_id == Library.id).scalar_subquery()
    )
    owned = (
        db.query(Library, members)
        .filter(Library.user_id == user.id, or_(Library.visibility.in_(SHARED_VISIBILITIES), members > 0))
        .order_by(Library.name)
        .all()
    )
    contributed: dict[UUID, int] = {}
    for model in (Thought, Document):
        rows = (
            db.query(model.library_id, func.count())
            .join(Library, Library.id == model.library_id)
            .filter(model.user_id == user.id, Library.user_id != user.id)
            .group_by(model.library_id)
        )
        for library_id, count in rows:
            contributed[library_id] = contributed.get(library_id, 0) + count
    joined_ids = select(LibraryMember.library_id).where(LibraryMember.user_id == user.id)
    joined = (
        db.query(Library)
        .filter(
            Library.user_id != user.id,
            or_(
                (Library.id.in_(joined_ids)) & Library.visibility.in_(SHARED_VISIBILITIES),
                Library.id.in_(list(contributed)),
            ),
        )
        .order_by(Library.name)
        .all()
    )
    return {
        "owned": [
            {"id": str(lib.id), "name": lib.name, "members": count, "public": lib.visibility == "public"}
            for lib, count in owned
        ],
        "joined": [{"id": str(lib.id), "name": lib.name, "contributions": contributed.get(lib.id, 0)} for lib in joined],
    }


def delete_account(db: Session, user: User) -> None:
    """Delete the user, their rows and their files. Content other people added stays with its authors."""
    user_id, telegram_id = user.id, user.telegram_id
    keys = [key for (key,) in db.query(Document.storage_key).filter(Document.user_id == user_id)]

    own_libraries = select(Library.id).where(Library.user_id == user_id)
    foreign_notes = select(Thought.id).where(Thought.library_id.in_(own_libraries), Thought.user_id != user_id)
    db.execute(
        delete(ContentSave)
        .where(
            ContentSave.thought_id.in_(foreign_notes),
            ContentSave.user_id != select(Thought.user_id).where(Thought.id == ContentSave.thought_id).scalar_subquery(),
        )
        .execution_options(synchronize_session=False)
    )
    for model in (Thought, Document, Library):
        ids = select(model.id).where(model.user_id == user_id)
        db.execute(
            delete(KnowledgeLink)
            .where(
                KnowledgeLink.user_id != user_id,
                or_(KnowledgeLink.source_id.in_(ids), KnowledgeLink.target_id.in_(ids)),
            )
            .execution_options(synchronize_session=False)
        )
    if telegram_id is not None:
        db.execute(delete(TelegramChat).where(TelegramChat.telegram_id == telegram_id))
    # Every table that references users cascades or clears the reference in the database.
    db.expunge_all()
    db.execute(delete(User).where(User.id == user_id))
    try:
        # Files go before the commit, so a storage failure keeps the account and the user can retry.
        storage.delete_user_files(user_id, keys)
    except Exception as exc:
        db.rollback()
        logger.error("Account files could not be deleted: %s", type(exc).__name__)
        raise AccountError(502, "storage_failed", "Stored files could not be deleted. Try again.") from None
    db.commit()
