from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.auth import _add_user, _ensure_dashboard, _issue_tokens
from app.core.config import get_settings
from app.core.database import get_db
from app.deps import get_current_user
from app.models import TelegramChat, TelegramLinkCode, User
from app.schemas import TokenResponse
from app.services import telegram
from app.services.telegram_text import LANGUAGES

router = APIRouter(prefix="/webapp")


class WebAppRequest(BaseModel):
    init_data: str = Field(min_length=1, max_length=8192)


class WebAppRegister(WebAppRequest):
    language: Literal["en", "ru", "uz"] | None = None


class WebAppSession(BaseModel):
    linked: bool
    language: str
    session: TokenResponse | None = None


def telegram_error(status: int, code: str, detail: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": detail})


def _verified(payload: WebAppRequest) -> dict:
    if not get_settings().telegram_configured:
        raise telegram_error(503, "not_configured", "Telegram is not configured on this server")
    try:
        return telegram.verify_init_data(payload.init_data)
    except telegram.InitDataError as exc:
        detail = "Telegram session has expired" if exc.code == "expired_init_data" else "Invalid Telegram session"
        # 400 keeps a rejected Telegram session apart from an expired LEO token.
        raise telegram_error(400, exc.code, detail) from None


def _linked(db: Session, telegram_id: int) -> User | None:
    return db.query(User).filter(User.telegram_id == telegram_id).one_or_none()


def _language(db: Session, sender: dict) -> str:
    chat = db.get(TelegramChat, sender["id"])
    client = str(sender.get("language_code") or "").split("-")[0].lower()
    for candidate in (chat.language if chat else None, client):
        if candidate in LANGUAGES:
            return candidate
    return "en"


def _reset_chat(db: Session, telegram_id: int) -> None:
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


@router.post("/login", response_model=WebAppSession)
def webapp_login(payload: WebAppRequest, db: Session = Depends(get_db)) -> WebAppSession:
    sender = _verified(payload)
    user = _linked(db, sender["id"])
    if user is None:
        return WebAppSession(linked=False, language=_language(db, sender))
    _ensure_dashboard(db, user)
    db.commit()
    return WebAppSession(linked=True, language=user.preferred_language, session=_issue_tokens(db, user))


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
        _reset_chat(db, sender["id"])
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
    user = db.query(User).filter(User.id == user.id).with_for_update().populate_existing().one()
    if user.telegram_id == telegram_id:
        return {"configured": True, "connected": True}
    if user.telegram_id is not None:
        raise telegram_error(409, "already_connected", "Telegram is already connected")
    if _linked(db, telegram_id) is not None:
        raise telegram_error(409, "telegram_taken", "This Telegram account is connected to another LEO account")
    user.telegram_id = telegram_id
    try:
        db.flush()
        _reset_chat(db, telegram_id)
        db.query(TelegramLinkCode).filter(TelegramLinkCode.user_id == user.id).delete(synchronize_session=False)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise telegram_error(409, "telegram_taken", "This Telegram account is connected to another LEO account") from None
    return {"configured": True, "connected": True}
