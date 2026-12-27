from __future__ import annotations

from uuid import UUID

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.models import ContentLike, ContentSave, Library, Thought, User
from app.schemas import LibraryOut
from app.services.permissions import can_access, library_role


def reactions(db: Session, user: User, column: str, ids: list[UUID]) -> dict[UUID, dict]:
    result = {item_id: {"like_count": 0, "liked": False, "saved": False} for item_id in ids}
    if not ids:
        return result
    like_col = getattr(ContentLike, column)
    save_col = getattr(ContentSave, column)
    for item_id, count in db.query(like_col, func.count()).filter(like_col.in_(ids)).group_by(like_col):
        result[item_id]["like_count"] = count
    for (item_id,) in db.query(like_col).filter(like_col.in_(ids), ContentLike.user_id == user.id):
        result[item_id]["liked"] = True
    for (item_id,) in db.query(save_col).filter(save_col.in_(ids), ContentSave.user_id == user.id):
        result[item_id]["saved"] = True
    return result


def libraries_out(db: Session, user: User, libraries: list[Library]) -> list[LibraryOut]:
    ids = [library.id for library in libraries]
    if not ids:
        return []
    marks = reactions(db, user, "library_id", ids)
    counts = dict(
        db.query(Thought.library_id, func.count()).filter(Thought.library_id.in_(ids)).group_by(Thought.library_id).all()
    )
    owner_ids = {library.user_id for library in libraries}
    owners = dict(db.query(User.id, User.full_name).filter(User.id.in_(owner_ids)).all())
    items = []
    for library in libraries:
        out = LibraryOut.model_validate(library)
        role = library_role(db, user, library) or "reader"
        out.role = role
        out.owner_name = owners.get(library.user_id)
        out.note_count = counts.get(library.id, 0)
        out.like_count = marks[library.id]["like_count"]
        out.liked = marks[library.id]["liked"]
        out.saved = marks[library.id]["saved"]
        if role != "owner":
            out.is_favorite = False
        items.append(out)
    return items


def library_out(db: Session, user: User, library: Library) -> LibraryOut:
    return libraries_out(db, user, [library])[0]


def drop_lost_saves(db: Session, library: Library, user_id: UUID | None = None) -> None:
    """Remove bookmarks that their holder can no longer open."""
    db.flush()
    thought_ids = db.query(Thought.id).filter(Thought.library_id == library.id)
    query = db.query(ContentSave).filter(or_(ContentSave.library_id == library.id, ContentSave.thought_id.in_(thought_ids)))
    if user_id is not None:
        query = query.filter(ContentSave.user_id == user_id)
    for save in query.all():
        holder = db.get(User, save.user_id)
        target = library if save.library_id else db.get(Thought, save.thought_id)
        if holder is None or not can_access(db, holder, target):
            db.delete(save)
