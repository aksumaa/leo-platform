import hmac
import json
import logging
import re
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.thoughts import _discard_audio, _store_embedding
from app.core.config import get_settings
from app.core.database import get_db
from app.core.redis import cache_delete_prefix
from app.core.security import hash_token
from app.deps import get_current_user
from app.models import Document, Library, TelegramChat, TelegramLinkCode, TelegramUpdate, Thought, User
from app.services import coins, coins_bot, metering, telegram
from app.services.ai import complete
from app.services.retrieval import retrieve_notes
from app.services.storage import store_bytes
from app.services.telegram_text import LANGUAGE_NAMES, LANGUAGES, TEXTS
from app.services.transcription import AUDIO_FORMATS, AudioUpload, TranscriptionError, normalize_language, sniff_audio, transcribe
from app.services.usage import ASSISTANT, TRANSCRIPTION, DailyLimitReached, has_storage, release_usage, reserve_usage

logger = logging.getLogger("leo.telegram")
router = APIRouter(prefix="/telegram", tags=["telegram"])

LINK_TTL = timedelta(minutes=10)
QUESTION_TTL = timedelta(minutes=10)
UPDATE_RETENTION = timedelta(days=3)
MAX_UPDATE_BYTES = 1024 * 1024
MESSAGE_LIMIT = 4000
NO_ANSWER = "NO_ANSWER"
LANGUAGE_FOR_PROMPT = {"uz": "Uzbek", "ru": "Russian", "en": "English"}


def _require_telegram() -> None:
    if not get_settings().telegram_configured:
        raise HTTPException(status_code=503, detail="Telegram is not configured on this server")


@router.get("/status")
def telegram_status(user: User = Depends(get_current_user)) -> dict:
    return {"configured": get_settings().telegram_configured, "connected": user.telegram_id is not None}


@router.get("/webhook-status")
def webhook_status(user: User = Depends(get_current_user)) -> dict:
    _require_telegram()
    settings = get_settings()
    try:
        info = telegram.call("getWebhookInfo", timeout=10)
        commands = telegram.call("getMyCommands", timeout=10)
    except telegram.TelegramError as exc:
        logger.warning("%s", exc)
        raise HTTPException(status_code=502, detail="Telegram could not be reached") from None
    info = info if isinstance(info, dict) else {}
    return {
        "registered": info.get("url") == telegram.app_url(f"{settings.api_prefix}/telegram/webhook"),
        "pending_updates": info.get("pending_update_count", 0),
        "has_recent_error": bool(info.get("last_error_date")),
        "commands": [item.get("command") for item in commands] if isinstance(commands, list) else [],
    }


@router.post("/link")
def create_link(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    _require_telegram()
    if user.telegram_id is not None:
        raise HTTPException(status_code=409, detail="Telegram is already connected")
    try:
        username = telegram.bot_username()
    except telegram.TelegramError as exc:
        logger.warning("%s", exc)
        raise HTTPException(status_code=502, detail="Telegram could not be reached") from None

    now = datetime.now(UTC)
    db.query(TelegramLinkCode).filter(TelegramLinkCode.user_id == user.id).delete(synchronize_session=False)
    code = secrets.token_urlsafe(24)
    expires_at = now + LINK_TTL
    db.add(TelegramLinkCode(user_id=user.id, code_hash=hash_token(code), expires_at=expires_at))
    db.commit()
    return {"url": f"https://t.me/{username}?start={code}", "expires_at": expires_at.isoformat()}


@router.delete("/link", status_code=204)
def disconnect(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> None:
    if user.telegram_id is not None:
        db.query(TelegramChat).filter(TelegramChat.telegram_id == user.telegram_id).update(
            {TelegramChat.awaiting_question_until: None}, synchronize_session=False
        )
        user.telegram_id = None
    db.query(TelegramLinkCode).filter(TelegramLinkCode.user_id == user.id).delete(synchronize_session=False)
    db.commit()


@router.post("/webhook")
async def webhook(request: Request, db: Session = Depends(get_db)) -> dict:
    _require_telegram()
    supplied = request.headers.get("X-Telegram-Bot-Api-Secret-Token", "")
    expected = get_settings().telegram_webhook_secret
    if not hmac.compare_digest(supplied.encode(), expected.encode()):
        raise HTTPException(status_code=403, detail="Invalid webhook secret")
    raw = await request.body()
    if len(raw) > MAX_UPDATE_BYTES:
        raise HTTPException(status_code=413, detail="Update is too large")
    try:
        payload = json.loads(raw)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid update") from None
    update_id = payload.get("update_id") if isinstance(payload, dict) else None
    if not isinstance(update_id, int) or isinstance(update_id, bool):
        raise HTTPException(status_code=400, detail="Invalid update")
    await run_in_threadpool(process_update, db, payload)
    return {"ok": True}


def process_update(db: Session, payload: dict) -> None:
    now = datetime.now(UTC)
    claimed = db.execute(
        insert(TelegramUpdate)
        .values(update_id=payload["update_id"], created_at=now)
        .on_conflict_do_nothing(index_elements=["update_id"])
        .returning(TelegramUpdate.update_id)
    ).scalar_one_or_none()
    if claimed is not None:
        db.query(TelegramUpdate).filter(TelegramUpdate.created_at < now - UPDATE_RETENTION).delete(
            synchronize_session=False
        )
    db.commit()
    if claimed is None:
        return

    callback = payload.get("callback_query")
    message = callback.get("message") if isinstance(callback, dict) else payload.get("message")
    if not isinstance(message, dict):
        return
    chat = message.get("chat") or {}
    sender = (callback if isinstance(callback, dict) else message).get("from") or {}
    sender_id = sender.get("id")
    # Only private chats, where the chat id is the sender's Telegram id.
    if chat.get("type") != "private" or not isinstance(sender_id, int) or chat.get("id") != sender_id:
        return
    if sender.get("is_bot"):
        return

    session = BotSession(db, sender)
    try:
        if session.user is not None and session.user.blocked_at is not None:
            session.reply(session.t("blocked"))
            return
        if session.user is not None:
            metering.bind_user(db, session.user)
            metering.record_feature("telegram")
            coins.sync(db, session.user)
        if isinstance(callback, dict):
            session.handle_callback(callback)
        else:
            session.handle_message(message)
    except telegram.TelegramError as exc:
        db.rollback()
        logger.warning("%s", exc)
    except Exception as exc:
        db.rollback()
        logger.error("Telegram update failed: %s", type(exc).__name__)
        try:
            session.reply(session.t("error"))
        except telegram.TelegramError:
            pass


def _chunks(text: str) -> list[str]:
    parts = []
    while len(text) > MESSAGE_LIMIT:
        cut = text.rfind("\n", 0, MESSAGE_LIMIT)
        if cut < MESSAGE_LIMIT // 2:
            cut = MESSAGE_LIMIT
        parts.append(text[:cut])
        text = text[cut:].lstrip("\n")
    parts.append(text)
    return parts


class BotSession:
    def __init__(self, db: Session, sender: dict) -> None:
        self.db = db
        self.telegram_id: int = sender["id"]
        self.first_name = str(sender.get("first_name") or "").strip()[:64] or "LEO"
        self.client_language = str(sender.get("language_code") or "").split("-")[0].lower()
        db.execute(insert(TelegramChat).values(telegram_id=self.telegram_id).on_conflict_do_nothing())
        db.commit()
        self.chat = db.get(TelegramChat, self.telegram_id)
        self.user = self._linked_user()
        self.storage_full = False

    def _linked_user(self) -> User | None:
        return self.db.query(User).filter(User.telegram_id == self.telegram_id).one_or_none()

    @property
    def language(self) -> str:
        for candidate in (
            self.chat.language,
            self.user.preferred_language if self.user else None,
            self.client_language,
        ):
            if candidate in LANGUAGES:
                return candidate
        return "en"

    def t(self, key: str, **values) -> str:
        text = TEXTS[self.language][key]
        for name, value in values.items():
            text = text.replace("{" + name + "}", str(value))
        return text

    def reply(self, text: str, keyboard: list[list[dict]] | None = None) -> None:
        parts = _chunks(text)
        for index, part in enumerate(parts):
            payload: dict = {
                "chat_id": self.telegram_id,
                "text": part,
                "link_preview_options": {"is_disabled": True},
            }
            if keyboard and index == len(parts) - 1:
                payload["reply_markup"] = {"inline_keyboard": keyboard}
            telegram.call("sendMessage", payload)

    def _open_button(self, path: str = "") -> dict:
        url = telegram.app_url(path)
        if url.startswith("https://"):
            return {"text": self.t("open"), "web_app": {"url": url}}
        return {"text": self.t("open"), "url": url}

    def _menu(self) -> list[list[dict]]:
        return [
            [self._open_button()],
            [{"text": self.t("assistant"), "callback_data": "ask"}],
            [
                {"text": self.t("help_button"), "callback_data": "help"},
                {"text": self.t("settings_button"), "callback_data": "settings"},
            ],
        ]

    def _require_user(self) -> User | None:
        if self.user is None:
            self.reply(self.t("link_needed", url=telegram.app_url("/settings")), [[self._open_button("/settings")]])
        return self.user

    def _set_awaiting(self, waiting: bool) -> None:
        self.chat.awaiting_question_until = datetime.now(UTC) + QUESTION_TTL if waiting else None
        self.db.commit()

    def handle_callback(self, callback: dict) -> None:
        try:
            telegram.call("answerCallbackQuery", {"callback_query_id": callback.get("id")})
        except telegram.TelegramError as exc:
            logger.warning("%s", exc)
        data = str(callback.get("data") or "")
        if data.startswith("pro:"):
            coins_bot.redeem(self, data)
        elif data == "ask":
            self._start_question()
        elif data == "help":
            self._help()
        elif data == "settings":
            self._settings()
        elif data.startswith("lang:") and data[5:] in LANGUAGES:
            self.chat.language = data[5:]
            self.db.commit()
            self.reply(self.t("language_saved"), self._menu())

    def handle_message(self, message: dict) -> None:
        voice = message.get("voice") or message.get("audio")
        if isinstance(voice, dict):
            self._set_awaiting(False)
            self._voice(voice)
            return
        text = str(message.get("text") or "").strip()
        if not text:
            if self._require_user():
                self.reply(self.t("unsupported"))
            return

        if text.startswith("/"):
            head, _, rest = text.partition(" ")
            command = head.split("@")[0].lower()
            rest = rest.strip()
            self._set_awaiting(False)
            if command == "/start":
                self._start(rest)
            elif command == "/coins":
                coins_bot.show_coins(self)
            elif command == "/invite":
                coins_bot.show_invite(self)
            elif command == "/help":
                self._help()
            elif command == "/settings":
                self._settings()
            elif command == "/ask":
                if rest:
                    self._answer(rest)
                else:
                    self._start_question()
            elif self._require_user():
                self.reply(self.t("unsupported"))
            return

        user = self._require_user()
        if user is None:
            return
        until = self.chat.awaiting_question_until
        if until is not None:
            self._set_awaiting(False)
            if until > datetime.now(UTC):
                self._answer(text)
                return
        self._save_note(user, text)
        self.reply(self.t("saved"))

    def _start(self, code: str) -> None:
        if code.startswith("ref_") and coins_bot.start_with_referral(self, code[4:]):
            return
        if code.startswith("ref_"):
            code = ""
        outcome = self._link(code) if code else None
        self.reply(self.t("start", first_name=self.first_name), self._menu())
        if outcome:
            self.reply(self.t(outcome))
        if self.user is None:
            self._require_user()

    def _link(self, code: str) -> str:
        if not re.fullmatch(r"[A-Za-z0-9_-]{16,64}", code):
            return "link_invalid"
        now = datetime.now(UTC)
        user_id = self.db.execute(
            update(TelegramLinkCode)
            .where(
                TelegramLinkCode.code_hash == hash_token(code),
                TelegramLinkCode.used_at.is_(None),
                TelegramLinkCode.expires_at > now,
            )
            .values(used_at=now)
            .returning(TelegramLinkCode.user_id)
        ).scalar_one_or_none()
        if user_id is None:
            self.db.rollback()
            return "link_invalid"
        target = self.db.query(User).filter(User.id == user_id).with_for_update().one()
        if target.blocked_at is not None:
            self.db.commit()
            return "blocked"
        if self.user is not None and self.user.id != target.id:
            self.db.commit()
            return "link_taken"
        if target.telegram_id is not None and target.telegram_id != self.telegram_id:
            self.db.commit()
            return "link_other"
        target.telegram_id = self.telegram_id
        try:
            self.db.commit()
        except IntegrityError:
            self.db.rollback()
            return "link_taken"
        self.user = target
        coins.sync(self.db, target, check_identities=True)
        return "linked"

    def _help(self) -> None:
        self.reply(self.t("help"))
        if self.user is None:
            self._require_user()

    def _settings(self) -> None:
        self.reply(
            self.t("settings"),
            [[{"text": LANGUAGE_NAMES[code], "callback_data": f"lang:{code}"} for code in LANGUAGES]],
        )

    def _start_question(self) -> None:
        if self._require_user() is None:
            return
        self._set_awaiting(True)
        self.reply(self.t("ask_prompt"))

    def _save_note(
        self, user: User, content: str, *, language: str | None = None, audio: AudioUpload | None = None
    ) -> Thought:
        inbox = self.db.query(Library).filter(Library.user_id == user.id, Library.kind == "inbox").first()
        library_id = inbox.id if inbox else None
        title = " ".join(content.split())[:48] or "Untitled"
        storage_key = None
        if audio and get_settings().audio_storage_enabled and not has_storage(self.db, user.id, len(audio.data)):
            self.storage_full = True
        elif audio and get_settings().audio_storage_enabled:
            try:
                storage_key = store_bytes(user.id, audio.filename, audio.data, audio.content_type)
            except Exception as exc:
                logger.warning("Could not store Telegram audio: %s", type(exc).__name__)
        try:
            document_id = None
            if storage_key:
                document = Document(
                    user_id=user.id,
                    library_id=library_id,
                    title=title,
                    original_filename=audio.filename,
                    file_url="",
                    file_type=audio.content_type,
                    file_size=len(audio.data),
                    storage_key=storage_key,
                )
                self.db.add(document)
                self.db.flush()
                document.file_url = f"/api/documents/{document.id}/file"
                document_id = document.id
            thought = Thought(
                user_id=user.id,
                library_id=library_id,
                document_id=document_id,
                title=title,
                content=content,
                content_type="voice" if audio else "note",
                detected_language=normalize_language(language),
                source_filename=audio.filename if audio else None,
            )
            self.db.add(thought)
            self.db.flush()
            _store_embedding(thought)
            self.db.commit()
        except Exception:
            self.db.rollback()
            _discard_audio(storage_key)
            raise
        cache_delete_prefix(f"thoughts:{user.id}:")
        return thought

    def _sources(self, sources: list[dict]) -> str:
        lines = [self.t("sources")]
        for index, source in enumerate(sources, start=1):
            lines.append(f"{index}. {source['title']}\n{telegram.app_url(source['href'])}")
        return "\n".join(lines)

    def _answer(self, question: str) -> None:
        user = self._require_user()
        if user is None:
            return
        question = question[:4000]
        sources = retrieve_notes(self.db, user, question)
        if not sources:
            self.reply(self.t("no_results"))
            return
        if not get_settings().ai_configured:
            self.reply(f"{self.t('ai_unavailable')}\n\n{self._sources(sources)}")
            return
        try:
            usage_id = reserve_usage(self.db, user.id, ASSISTANT)
        except DailyLimitReached as exc:
            self.reply(self.t("assistant_limit", limit=exc.limit))
            return

        context = "\n\n".join(
            f"[{index}] {source['title']}: {source['content']}" for index, source in enumerate(sources, start=1)
        )
        prompt = (
            f"Question: {question}\n\n"
            f"The user's saved notes:\n{context}\n\n"
            f"Answer in {LANGUAGE_FOR_PROMPT[self.language]} using only these notes. "
            "Cite the note numbers you use, such as [1]. "
            f"If these notes do not answer the question, reply with exactly {NO_ANSWER}."
        )
        self.db.commit()
        try:
            answer = complete([{"role": "user", "content": prompt}])
        except HTTPException:
            release_usage(self.db, usage_id)
            self.reply(self.t("ai_failed"))
            return
        if not answer or answer.strip().strip(".`*") == NO_ANSWER:
            self.reply(self.t("no_results"))
            return
        cited = {int(number) for number in re.findall(r"\[(\d+)\]", answer)}
        used = [source for index, source in enumerate(sources, start=1) if index in cited]
        if used and len(used) < len(sources):
            lines = [self.t("sources")]
            for index, source in enumerate(sources, start=1):
                if index in cited:
                    lines.append(f"{index}. {source['title']}\n{telegram.app_url(source['href'])}")
            listing = "\n".join(lines)
        else:
            listing = self._sources(sources)
        self.reply(f"{answer}\n\n{listing}")

    def _voice(self, voice: dict) -> None:
        user = self._require_user()
        if user is None:
            return
        settings = get_settings()
        if not settings.transcription_configured:
            self.reply(self.t("voice_unavailable"))
            return
        limit = settings.transcription_limit_bytes
        size = voice.get("file_size")
        if isinstance(size, int) and size > limit:
            self.reply(self.t("voice_too_large"))
            return
        file_id = voice.get("file_id")
        if not isinstance(file_id, str):
            self.reply(self.t("voice_failed"))
            return
        try:
            usage_id = reserve_usage(self.db, user.id, TRANSCRIPTION)
        except DailyLimitReached as exc:
            self.reply(self.t("transcription_limit", limit=exc.limit))
            return
        except TranscriptionError:
            self.reply(self.t("rate_limited"))
            return

        try:
            data = telegram.download_file(file_id, limit)
        except telegram.TelegramError as exc:
            logger.warning("%s", exc)
            release_usage(self.db, usage_id)
            self.reply(self.t("voice_failed"))
            return
        if len(data) > limit:
            release_usage(self.db, usage_id)
            self.reply(self.t("voice_too_large"))
            return
        content_type = sniff_audio(data)
        if content_type is None:
            release_usage(self.db, usage_id)
            self.reply(self.t("voice_failed"))
            return

        metering.hint_audio_seconds(voice.get("duration"))
        audio = AudioUpload(filename=f"telegram-voice{AUDIO_FORMATS[content_type]}", content_type=content_type, data=data)
        try:
            result = transcribe(audio)
        except TranscriptionError as exc:
            if exc.code != "empty_result":
                release_usage(self.db, usage_id)
            key = {
                "empty_result": "voice_empty",
                "not_configured": "voice_unavailable",
                "file_too_large": "voice_too_large",
                "rate_limited": "rate_limited",
            }.get(exc.code, "voice_failed")
            self.reply(self.t(key))
            return
        self._save_note(user, result.text[:100_000], language=result.language, audio=audio)
        self.reply(f"{result.text}\n\n{self.t('voice_saved')}")
        if self.storage_full:
            self.reply(coins_bot.t(self, "storage_full"))
