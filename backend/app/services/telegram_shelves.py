"""Moving bot notes between libraries (shelves)."""

import base64
import re
import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import ContentSave, Library, LibraryMember, TelegramShelfMove, Thought, User
from app.services.permissions import ADD, SHARED_VISIBILITIES, can_access

RECENT_SHELVES = 5
SHELF_NAME_LIMIT = 60


def encode_id(value: uuid.UUID) -> str:
    return base64.urlsafe_b64encode(value.bytes).decode().rstrip("=")


def decode_id(value: str) -> uuid.UUID | None:
    if not re.fullmatch(r"[A-Za-z0-9_-]{22}", value):
        return None
    raw = base64.urlsafe_b64decode(value + "==")
    result = uuid.UUID(bytes=raw)
    return result if encode_id(result) == value else None


def writable_shelf(db: Session, user: User, library_id: uuid.UUID | None) -> Library | None:
    """Return the library only when the user owns it or is an editor."""
    if library_id is None:
        return None
    library = db.get(Library, library_id, populate_existing=True)
    if library is None or not can_access(db, user, library, ADD):
        return None
    return library


def own_note(db: Session, user: User, thought_id: uuid.UUID | None) -> Thought | None:
    """Return the user's own note when its current shelf is still writable."""
    if thought_id is None:
        return None
    thought = db.query(Thought).filter(Thought.id == thought_id, Thought.user_id == user.id).with_for_update().one_or_none()
    if thought is None:
        return None
    if thought.library_id is not None and writable_shelf(db, user, thought.library_id) is None:
        return None
    return thought


def inbox_of(db: Session, user: User) -> Library | None:
    return db.query(Library).filter(Library.user_id == user.id, Library.kind == "inbox").first()


def recent_shelves(db: Session, user: User, exclude: uuid.UUID | None = None) -> list[Library]:
    editable = select(LibraryMember.library_id).where(LibraryMember.user_id == user.id, LibraryMember.role == "editor")
    last_note = (
        select(func.max(Thought.updated_at))
        .where(Thought.library_id == Library.id, Thought.user_id == user.id)
        .correlate(Library)
        .scalar_subquery()
    )
    query = db.query(Library).filter(
        Library.kind != "inbox",
        or_(
            Library.user_id == user.id,
            Library.id.in_(editable) & Library.visibility.in_(SHARED_VISIBILITIES),
        ),
    )
    if exclude is not None:
        query = query.filter(Library.id != exclude)
    rows = query.order_by(func.greatest(Library.last_opened_at, last_note).desc(), Library.id).limit(RECENT_SHELVES * 2).all()
    return [row for row in rows if can_access(db, user, row, ADD)][:RECENT_SHELVES]


def move_note(db: Session, user: User, thought: Thought, shelf: Library) -> None:
    previous = thought.library_id
    if previous == shelf.id:
        return
    thought.library_id = shelf.id
    thought.collection_id = None
    document = thought.document
    if document is not None and document.user_id == user.id and thought.source_filename:
        document.library_id = shelf.id
        document.collection_id = None
    move = db.get(TelegramShelfMove, thought.id)
    if move is None:
        db.add(TelegramShelfMove(thought_id=thought.id, library_id=shelf.id, previous_library_id=previous))
    else:
        move.library_id = shelf.id
        move.previous_library_id = previous
    _drop_lost_saves(db, thought)


def undo_move(db: Session, user: User, thought: Thought, shelf: Library) -> Library | None:
    move = db.get(TelegramShelfMove, thought.id)
    if move is None or move.library_id != shelf.id or thought.library_id != shelf.id:
        return None
    target = writable_shelf(db, user, move.previous_library_id) if move.previous_library_id else inbox_of(db, user)
    if target is None:
        return None
    move_note(db, user, thought, target)
    db.delete(move)
    return target


def _drop_lost_saves(db: Session, thought: Thought) -> None:
    db.flush()
    for save in db.query(ContentSave).filter(ContentSave.thought_id == thought.id).all():
        holder = db.get(User, save.user_id)
        if holder is None or not can_access(db, holder, thought):
            db.delete(save)


def create_shelf(db: Session, user: User, name: str) -> Library:
    clean = " ".join(name.split())[:SHELF_NAME_LIMIT]
    existing = (
        db.query(Library)
        .filter(Library.user_id == user.id, Library.kind != "inbox", func.lower(Library.name) == clean.lower())
        .first()
    )
    if existing is not None:
        return existing
    library = Library(user_id=user.id, name=clean, kind="personal", icon="library", color="#6d28d9", visibility="private")
    db.add(library)
    db.flush()
    return library
