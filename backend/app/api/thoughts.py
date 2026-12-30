import logging
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from sqlalchemy import or_
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, selectinload

from app.api.helpers import (
    ensure_library_links,
    get_collection_for,
    get_library_for,
    get_owned_document,
    get_thought_for,
    sync_tags,
    thought_out,
    visible_thought,
)
from app.core.config import get_settings
from app.core.database import get_db
from app.core.redis import cache_delete_prefix
from app.deps import get_current_user
from app.models import BookMaterial, Document, Library, Tag, Thought, User
from app.schemas import Page, ThoughtCreate, ThoughtOut, ThoughtUpdate
from app.services.embeddings import embed_text
from app.services.permissions import DELETE, EDIT, access_scope, can_access
from app.services.storage import delete_bytes, store_bytes
from app.services.usage import require_storage
from app.services.transcription import TranscriptionError, normalize_language, read_audio, safe_filename

logger = logging.getLogger("leo.thoughts")
MAX_VOICE_NOTE_CHARS = 100_000


def _store_embedding(thought: Thought) -> None:
    vector, kind = embed_text(f"{thought.title}\n{thought.content}")
    thought.embedding = vector
    thought.embedding_kind = kind

router = APIRouter(prefix="/thoughts", tags=["thoughts"])


@router.post("", response_model=ThoughtOut, status_code=status.HTTP_201_CREATED)
def create_thought(
    payload: ThoughtCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    library_id, collection_id = ensure_library_links(db, user, payload.library_id, payload.collection_id)
    if payload.document_id:
        get_owned_document(db, user, payload.document_id)
    title = (payload.title or "").strip() or (payload.content.strip()[:48] or "Untitled")
    thought = Thought(
        user_id=user.id,
        library_id=library_id,
        collection_id=collection_id,
        document_id=payload.document_id,
        title=title,
        content=payload.content,
        content_type=payload.content_type,
        is_favorite=payload.is_favorite,
        url=payload.url,
    )
    db.add(thought)
    db.flush()
    _store_embedding(thought)
    sync_tags(db, user, thought, payload.tags)
    db.commit()
    db.refresh(thought)
    cache_delete_prefix(f"thoughts:{user.id}:")
    return thought_out(thought)


def _discard_audio(storage_key: str | None) -> None:
    if not storage_key:
        return
    try:
        delete_bytes(storage_key)
    except Exception as exc:
        logger.warning("Could not remove stored audio: %s", type(exc).__name__)


@router.post("/voice", response_model=ThoughtOut, status_code=status.HTTP_201_CREATED)
def create_voice_thought(
    content: str = Form(...),
    title: str | None = Form(default=None, max_length=300),
    library_id: UUID | None = Form(default=None),
    new_library_name: str | None = Form(default=None, max_length=200),
    detected_language: str | None = Form(default=None),
    source_filename: str | None = Form(default=None),
    file: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Save a reviewed transcript, optionally with its original audio and a new library."""
    audio = None
    if file is not None:
        try:
            if not get_settings().audio_storage_enabled:
                raise TranscriptionError(409, "storage_unavailable", "Audio storage is not available on this server")
            audio = read_audio(file)
        finally:
            file.file.close()

    body = content.strip()
    if not body:
        raise TranscriptionError(422, "empty_note", "Add some text before saving")
    if len(body) > MAX_VOICE_NOTE_CHARS:
        raise TranscriptionError(413, "note_too_long", "This note is too long to save")
    library_name = (new_library_name or "").strip()
    if library_name and library_id:
        raise TranscriptionError(422, "invalid_library", "Choose an existing library or a new one")
    if library_id:
        ensure_library_links(db, user, library_id, None)

    if audio:
        require_storage(db, user.id, len(audio.data))

    note_title = (title or "").strip() or body[:48]
    filename = audio.filename if audio else (safe_filename(source_filename, "") or None)
    storage_key: str | None = None
    try:
        if library_name:
            library = Library(user_id=user.id, name=library_name, kind="personal", icon="library", color="#6d28d9")
            db.add(library)
            db.flush()
            target_library = library.id
        elif library_id:
            target_library = library_id
        else:
            inbox = db.query(Library).filter(Library.user_id == user.id, Library.kind == "inbox").first()
            target_library = inbox.id if inbox else None

        document_id = None
        if audio:
            try:
                storage_key = store_bytes(user.id, audio.filename, audio.data, audio.content_type)
            except Exception as exc:
                logger.warning("Could not store audio: %s", type(exc).__name__)
                raise TranscriptionError(503, "storage_failed", "The original audio could not be stored") from None
            document = Document(
                user_id=user.id,
                library_id=target_library,
                title=note_title,
                original_filename=audio.filename,
                file_url="",
                file_type=audio.content_type,
                file_size=len(audio.data),
                storage_key=storage_key,
            )
            db.add(document)
            db.flush()
            document.file_url = f"/api/documents/{document.id}/file"
            document_id = document.id

        thought = Thought(
            user_id=user.id,
            library_id=target_library,
            document_id=document_id,
            title=note_title,
            content=body,
            content_type="voice",
            detected_language=normalize_language(detected_language),
            source_filename=filename,
        )
        db.add(thought)
        db.flush()
        _store_embedding(thought)
        db.commit()
    except TranscriptionError:
        db.rollback()
        _discard_audio(storage_key)
        raise
    except SQLAlchemyError as exc:
        db.rollback()
        _discard_audio(storage_key)
        logger.warning("Could not save voice note: %s", type(exc).__name__)
        raise TranscriptionError(503, "save_failed", "The note could not be saved") from None
    except Exception:
        db.rollback()
        _discard_audio(storage_key)
        raise

    db.refresh(thought)
    cache_delete_prefix(f"thoughts:{user.id}:")
    return thought_out(thought)


@router.get("", response_model=Page)
def list_thoughts(
    q: str | None = None,
    library_id: UUID | None = None,
    collection_id: UUID | None = None,
    content_type: str | None = None,
    favorite: bool | None = None,
    tag: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    query = db.query(Thought).options(selectinload(Thought.tags))
    if library_id or collection_id:
        if library_id:
            get_library_for(db, user, library_id)
        if collection_id:
            collection = get_collection_for(db, user, collection_id)
            query = query.filter(Thought.library_id == collection.library_id)
    else:
        query = query.filter(access_scope(user, Thought))
    if q:
        like = f"%{q.strip()}%"
        query = query.filter(or_(Thought.title.ilike(like), Thought.content.ilike(like)))
    if library_id:
        query = query.filter(Thought.library_id == library_id)
    if collection_id:
        query = query.filter(Thought.collection_id == collection_id)
    if content_type:
        query = query.filter(Thought.content_type == content_type)
    if favorite is not None:
        query = query.filter(Thought.is_favorite == favorite)
    if tag:
        query = query.join(Thought.tags).filter(Tag.name == tag.strip().lower())
    total = query.count()
    items = (
        query.order_by(Thought.updated_at.desc(), Thought.id)
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return {"items": [visible_thought(db, user, item) for item in items if can_access(db, user, item)], "total": total, "page": page, "page_size": page_size}


@router.get("/{thought_id}", response_model=ThoughtOut)
def get_thought(
    thought_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    thought = get_thought_for(db, user, thought_id)
    return visible_thought(db, user, thought)


@router.put("/{thought_id}", response_model=ThoughtOut)
def update_thought(
    thought_id: UUID,
    payload: ThoughtUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    thought = get_thought_for(db, user, thought_id, EDIT)
    data = payload.model_dump(exclude_unset=True)
    tags = data.pop("tags", None)
    if "library_id" in data or "collection_id" in data:
        library_id = data.get("library_id", thought.library_id)
        collection_id = data.get("collection_id", thought.collection_id)
        if (library_id, collection_id) != (thought.library_id, thought.collection_id):
            library_id, collection_id = ensure_library_links(db, user, library_id, collection_id)
        thought.library_id = library_id
        thought.collection_id = collection_id
        data.pop("library_id", None)
        data.pop("collection_id", None)
    if data.get("document_id"):
        get_owned_document(db, user, data["document_id"])
    for key, value in data.items():
        setattr(thought, key, value)
    if tags is not None:
        sync_tags(db, user, thought, tags)
    _store_embedding(thought)
    db.commit()
    db.refresh(thought)
    cache_delete_prefix(f"thoughts:{user.id}:")
    return thought_out(thought)


@router.delete("/{thought_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_thought(
    thought_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    thought = get_thought_for(db, user, thought_id, DELETE)
    author_id = thought.user_id
    storage_key = None
    document = thought.document if thought.source_filename else None
    if (
        document is not None
        and document.user_id == author_id
        and can_access(db, user, document, DELETE)
        and document.file_type.startswith("audio/")
    ):
        shared = db.query(Thought).filter(Thought.document_id == document.id, Thought.id != thought.id).count()
        in_books = db.query(BookMaterial).filter(BookMaterial.document_id == document.id).count()
        if not shared and not in_books:
            storage_key = document.storage_key
            db.delete(document)
    db.delete(thought)
    db.commit()
    _discard_audio(storage_key)
    cache_delete_prefix(f"thoughts:{author_id}:")
