"""Password reset, re-authentication and account deletion."""

import hashlib
import hmac
import json
import logging
import re
import secrets
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import delete, func, or_, select, text, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password, hash_token
from app.models import (
    CoinEntry,
    ContentSave,
    Document,
    KnowledgeLink,
    Library,
    LibraryMember,
    PasswordResetToken,
    PendingReferral,
    ReauthProof,
    RefreshToken,
    TelegramChat,
    TelegramLinkCode,
    Thought,
    User,
    UserAuthAccount,
)
from app.services import coins, login_limit, mailer, rate_limit, storage, telegram
from app.services.permissions import SHARED_VISIBILITIES

logger = logging.getLogger("leo.account")

RESET_TTL = timedelta(minutes=30)
REAUTH_TTL = timedelta(minutes=10)
DAILY_RESET_EMAILS = 300  # Stays below Gmail's daily sending limit.

CODE = "code"
GOOGLE = "google"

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
    return hmac.new(secret, f"{kind}:{user_id}:{value}".encode(), hashlib.sha256).hexdigest()


def _consume(db: Session, token_hash: str) -> UUID | None:
    """Mark a live token used in one statement, so two requests cannot both use it."""
    now = datetime.now(UTC)
    return db.execute(
        update(PasswordResetToken)
        .where(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.used_at.is_(None),
            PasswordResetToken.expires_at > now,
        )
        .values(used_at=now)
        .returning(PasswordResetToken.user_id)
        .execution_options(synchronize_session=False)
    ).scalar_one_or_none()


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
    user.sessions_revoked_at = now
    db.query(ReauthProof).filter(ReauthProof.user_id == user.id).delete(synchronize_session=False)
    db.query(TelegramLinkCode).filter(TelegramLinkCode.user_id == user.id).delete(synchronize_session=False)
    login_limit.clear(db, user.email)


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
    values = {"proof_hash": _proof_hash(kind, user_id, value), "expires_at": datetime.now(UTC) + REAUTH_TTL}
    db.execute(
        insert(ReauthProof)
        .values(user_id=user_id, kind=kind, **values)
        .on_conflict_do_update(index_elements=["user_id", "kind"], set_=values)
    )


def _live_proof(kind: str, user_id: UUID, value: str):
    return (
        ReauthProof.user_id == user_id,
        ReauthProof.kind == kind,
        ReauthProof.proof_hash == _proof_hash(kind, user_id, value),
        ReauthProof.expires_at > datetime.now(UTC),
    )


def _consume_proof(db: Session, kind: str, user_id: UUID, value: str) -> bool:
    return db.query(ReauthProof).filter(*_live_proof(kind, user_id, value)).delete(synchronize_session=False) == 1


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
        _consume_proof(db, CODE, user.id, code)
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
    return db.query(ReauthProof.user_id).filter(*_live_proof(GOOGLE, user_id, proof)).first() is not None


def consume_proof(db: Session, user: User, code: str | None, google_proof: str | None) -> None:
    if code:
        if _consume_proof(db, CODE, user.id, code.strip()):
            return
        db.rollback()
        raise AccountError(400, "invalid_code", "The code is wrong or has expired")
    if google_proof and _consume_proof(db, GOOGLE, user.id, google_proof):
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


def _forget_references(db: Session, user_id: UUID) -> None:
    """Remove identifiers of this account that other people's rows would otherwise keep."""
    # The inviter keeps the reward; only the invitee's id leaves the ledger key.
    db.execute(
        update(CoinEntry)
        .where(CoinEntry.idempotency_key == f"referral:{user_id}")
        .values(idempotency_key=f"referral:deleted:{secrets.token_hex(16)}")
        .execution_options(synchronize_session=False)
    )
    gone = {
        str(item)
        for model in (Thought, Document, Library)
        for item in db.scalars(select(model.id).where(model.user_id == user_id))
    }
    if not gone:
        return
    pattern = re.compile("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")

    def kept(entry) -> bool:
        if not isinstance(entry, dict):
            return True
        return gone.isdisjoint(pattern.findall(f"{entry.get('id', '')} {entry.get('href', '')}".lower()))

    scans = (
        (
            "SELECT user_id, recent_views FROM dashboard_preferences "
            "WHERE user_id <> :u AND recent_views <> '[]'::jsonb",
            "UPDATE dashboard_preferences SET recent_views = CAST(:v AS jsonb) WHERE user_id = :k",
        ),
        (
            "SELECT m.id, m.sources FROM ai_messages m JOIN ai_conversations c ON c.id = m.conversation_id "
            "WHERE c.user_id <> :u AND m.sources <> '[]'::jsonb",
            "UPDATE ai_messages SET sources = CAST(:v AS jsonb) WHERE id = :k",
        ),
    )
    for find, store in scans:
        for key, entries in db.execute(text(find), {"u": user_id}).all():
            if isinstance(entries, list) and not all(kept(entry) for entry in entries):
                remaining = [entry for entry in entries if kept(entry)]
                db.execute(text(store), {"v": json.dumps(remaining), "k": key})


def delete_account(db: Session, user: User) -> None:
    """Delete the user, their rows and their files. Content other people added stays with its authors."""
    user_id, telegram_id = user.id, user.telegram_id
    # Only these keyed hashes outlive the account, so its rewards are not granted twice.
    coins.claim_identities(db, user)
    for key in (f"reauth:{user_id}", f"reauth-day:{user_id}", f"code:{user_id}"):
        rate_limit.clear(db, key)
    if user.email:
        rate_limit.clear(db, f"forgot-email:{user.email.lower()}")
        login_limit.clear(db, user.email)
    _forget_references(db, user_id)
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
        db.execute(delete(PendingReferral).where(PendingReferral.telegram_id == telegram_id))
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
