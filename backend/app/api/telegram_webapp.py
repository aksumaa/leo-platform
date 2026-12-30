"""Mini App sign-up and one-tap linking. Sign-in itself stays on POST /api/auth/telegram."""

from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.auth import _add_user, _issue_tokens
from app.core.config import get_settings
from app.core.database import get_db
from app.deps import get_current_user
from app.models import TelegramChat, TelegramLinkCode, User
from app.schemas import TokenResponse
from app.services import telegram
from app.services.telegram_text import LANGUAGES

router = APIRouter(prefix="/telegram/webapp", tags=["telegram"])


class TelegramWebAppError(Exception):
    def __init__(self, status_code: int, code: str, detail: str) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.code = code
        self.detail = detail


class WebAppRequest(BaseModel):
    init_data: str = Field(min_length=1, max_length=8192)


class WebAppRegister(WebAppRequest):
    language: Literal["en", "ru", "uz"] | None = None


def _verified(payload: WebAppRequest) -> dict:
    settings = get_settings()
    if not settings.telegram_configured:
        raise TelegramWebAppError(503, "not_configured", "Telegram is not configured on this server")
    invalid = TelegramWebAppError(400, "invalid_init_data", "Invalid Telegram session")
    # 400 keeps a rejected Telegram session apart from an expired LEO token.
    try:
        sender = telegram.verify_init_data(payload.init_data, settings.bot_token)
    except ValueError as exc:
        if str(exc) == "Expired initData":
            raise TelegramWebAppError(400, "expired_init_data", "Telegram session has expired") from None
        raise invalid from None
    except TypeError:  # compare_digest rejects non-ASCII hashes.
        raise invalid from None
    if sender["id"] >= 2**63 or sender.get("is_bot"):
        raise invalid
    return sender


def _linked(db: Session, telegram_id: int) -> User | None:
    return db.query(User).filter(User.telegram_id == telegram_id).one_or_none()


def _language(db: Session, sender: dict) -> str:
    chat = db.get(TelegramChat, sender["id"])
    client = str(sender.get("language_code") or "").split("-")[0].lower()
    for candidate in (chat.language if chat else None, client):
        if candidate in LANGUAGES:
            return candidate
    return "en"


def reset_chat(db: Session, telegram_id: int) -> None:
    """Forget bot state left by a previously linked account."""
    db.execute(insert(TelegramChat).values(telegram_id=telegram_id).on_conflict_do_nothing())
    db.query(TelegramChat).filter(TelegramChat.telegram_id == telegram_id).update(
        {
            TelegramChat.awaiting_question_until: None,
            TelegramChat.default_library_id: None,
            TelegramChat.shelf_thought_id: None,
            TelegramChat.shelf_until: None,
        },
        synchronize_session=False,
    )


@router.post("/status")
def webapp_status(payload: WebAppRequest, db: Session = Depends(get_db)) -> dict:
    sender = _verified(payload)
    user = _linked(db, sender["id"])
    return {"linked": user is not None, "language": user.preferred_language if user else _language(db, sender)}


@router.post("/register", response_model=TokenResponse)
def webapp_register(payload: WebAppRegister, db: Session = Depends(get_db)) -> TokenResponse:
    sender = _verified(payload)
    existing = _linked(db, sender["id"])
    if existing is not None:
        return _issue_tokens(db, existing)
    name = " ".join(str(sender.get(key) or "").strip() for key in ("first_name", "last_name")).strip()
    user = User(
        email=None,
        password_hash=None,
        full_name=(name or str(sender.get("username") or "") or "LEO user")[:200],
        preferred_language=payload.language or _language(db, sender),
        onboarding_step=1,
        onboarding_preferences={},
        telegram_id=sender["id"],
    )
    try:
        _add_user(db, user)
        reset_chat(db, sender["id"])
        db.commit()
    except IntegrityError:
        db.rollback()
        user = _linked(db, sender["id"])
        if user is None:
            raise
    return _issue_tokens(db, user)


@router.post("/link")
def webapp_link(payload: WebAppRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    sender = _verified(payload)
    telegram_id = sender["id"]
    taken = TelegramWebAppError(409, "telegram_taken", "This Telegram account is connected to another LEO account")
    user = db.query(User).filter(User.id == user.id).with_for_update().populate_existing().one()
    if user.telegram_id == telegram_id:
        return {"configured": True, "connected": True}
    if user.telegram_id is not None:
        raise TelegramWebAppError(409, "already_connected", "Telegram is already connected")
    if _linked(db, telegram_id) is not None:
        raise taken
    user.telegram_id = telegram_id
    from app.services import coins

    try:
        coins.claim_identities(db, user)
        reset_chat(db, telegram_id)
        db.query(TelegramLinkCode).filter(TelegramLinkCode.user_id == user.id).delete(synchronize_session=False)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise taken from None
    coins.sync(db, user, check_identities=True)
    return {"configured": True, "connected": True}
