"""The single place that decides who may use LEO content."""

from __future__ import annotations

from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import and_, exists, or_, select
from sqlalchemy.orm import Session

from app.models import Book, Chapter, Collection, Document, Library, LibraryBlock, LibraryMember, Thought, User

VISIBILITIES = {"private", "unlisted", "selected", "public"}
SHARED_VISIBILITIES = ("selected", "public")
READ = "read"
ADD = "add"
EDIT = "edit"
DELETE = "delete"
MANAGE = "manage"
EXPORT = "export"
OWN = "own"


def library_role(db: Session, user: User, library: Library | None) -> str | None:
    """Return owner, editor, viewer, reader (a signed-in visitor of a public library) or None."""
    if library is None or user is None:
        return None
    if library.user_id == user.id:
        return "owner"
    if library.visibility not in SHARED_VISIBILITIES:
        return None
    if db.get(LibraryBlock, (library.id, user.id)) is not None:
        return None
    member = db.get(LibraryMember, (library.id, user.id))
    if member is not None:
        return member.role
    return "reader" if library.visibility == "public" else None


def _library_allows(role: str | None, action: str) -> bool:
    if role is None:
        return False
    if role == "owner":
        return True
    if action == READ:
        return True
    if action == ADD:
        return role == "editor"
    return False


def can_access(db: Session, user: User, resource: object | None, action: str = READ) -> bool:
    """Decide whether `user` may perform `action` on `resource`."""
    if resource is None or user is None:
        return False
    if isinstance(resource, Library):
        return _library_allows(library_role(db, user, resource), action)
    if isinstance(resource, Collection):
        return _library_allows(library_role(db, user, db.get(Library, resource.library_id)), action)
    if isinstance(resource, (Thought, Document)):
        if resource.user_id == user.id:
            return True
        if action not in (READ, DELETE) or resource.library_id is None:
            return False
        role = library_role(db, user, db.get(Library, resource.library_id))
        return role is not None if action == READ else role == "owner"
    if isinstance(resource, Chapter):
        return resource.book is not None and resource.book.user_id == user.id
    return getattr(resource, "user_id", None) == user.id


def require_access(db: Session, user: User, model: type, resource_id: UUID, action: str = READ, detail: str = "Not found"):
    """Load a resource through `can_access`. Hidden resources look missing."""
    resource = db.get(model, resource_id)
    if not can_access(db, user, resource, READ):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail)
    if action != READ and not can_access(db, user, resource, action):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have permission to do this")
    return resource


def _member_library_ids(user: User):
    blocked = exists().where(LibraryBlock.library_id == Library.id, LibraryBlock.user_id == user.id)
    return (
        select(LibraryMember.library_id)
        .join(Library, Library.id == LibraryMember.library_id)
        .where(LibraryMember.user_id == user.id, Library.visibility.in_(SHARED_VISIBILITIES), ~blocked)
    )


def access_scope(user: User, model: type, *, shared: bool = False):
    """SQL filter for listings. `shared` adds libraries the user owns or has joined."""
    if model is Chapter:
        return Chapter.book_id.in_(select(Book.id).where(Book.user_id == user.id))
    owned = model.user_id == user.id
    if not shared:
        return owned
    if model is Library:
        return or_(owned, Library.id.in_(_member_library_ids(user)))
    if model in (Thought, Document):
        own_libraries = select(Library.id).where(Library.user_id == user.id)
        return or_(owned, model.library_id.in_(own_libraries), model.library_id.in_(_member_library_ids(user)))
    return owned


def public_scope(user: User):
    blocked = exists().where(LibraryBlock.library_id == Library.id, LibraryBlock.user_id == user.id)
    return and_(Library.visibility == "public", ~blocked)


def allowed(db: Session, user: User, resources, action: str = READ) -> list:
    return [item for item in resources if can_access(db, user, item, action)]
