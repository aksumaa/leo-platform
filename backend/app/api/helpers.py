from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models import Book, Collection, Document, Library, Tag, Thought, User
from app.services.permissions import ADD, MANAGE, OWN, READ, can_access, require_access


def not_found(detail: str = "Not found") -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail)


def get_owned_library(db: Session, user: User, library_id: UUID) -> Library:
    return require_access(db, user, Library, library_id, MANAGE, "Library not found")


def get_library_for(db: Session, user: User, library_id: UUID, action: str = READ) -> Library:
    return require_access(db, user, Library, library_id, action, "Library not found")


def get_owned_collection(db: Session, user: User, collection_id: UUID) -> Collection:
    return require_access(db, user, Collection, collection_id, MANAGE, "Collection not found")


def get_collection_for(db: Session, user: User, collection_id: UUID, action: str = READ) -> Collection:
    return require_access(db, user, Collection, collection_id, action, "Collection not found")


def get_owned_thought(db: Session, user: User, thought_id: UUID) -> Thought:
    return require_access(db, user, Thought, thought_id, OWN, "Thought not found")


def get_thought_for(db: Session, user: User, thought_id: UUID, action: str = READ) -> Thought:
    return require_access(db, user, Thought, thought_id, action, "Thought not found")


def get_owned_document(db: Session, user: User, document_id: UUID) -> Document:
    return require_access(db, user, Document, document_id, OWN, "Document not found")


def get_document_for(db: Session, user: User, document_id: UUID, action: str = READ) -> Document:
    return require_access(db, user, Document, document_id, action, "Document not found")


def get_owned_book(db: Session, user: User, book_id: UUID) -> Book:
    return require_access(db, user, Book, book_id, OWN, "Book not found")


def thought_out(thought: Thought) -> dict:
    return {
        "id": thought.id,
        "user_id": thought.user_id,
        "library_id": thought.library_id,
        "collection_id": thought.collection_id,
        "document_id": thought.document_id,
        "title": thought.title,
        "content": thought.content,
        "content_type": thought.content_type,
        "is_favorite": thought.is_favorite,
        "url": thought.url,
        "tags": [tag.name for tag in thought.tags],
        "detected_language": thought.detected_language,
        "source_filename": thought.source_filename,
        "created_at": thought.created_at,
        "updated_at": thought.updated_at,
    }


def visible_thought(db: Session, user: User, thought: Thought) -> dict:
    """Serialize a note without exposing the author's private details to other readers."""
    data = thought_out(thought)
    if thought.user_id != user.id:
        data["is_favorite"] = False
        if thought.document_id and not can_access(db, user, db.get(Document, thought.document_id)):
            data["document_id"] = None
    return data


def sync_tags(db: Session, user: User, thought: Thought, names: list[str]) -> None:
    cleaned = []
    for name in names:
        value = name.strip().lower()
        if value and value not in cleaned:
            cleaned.append(value)
    tags: list[Tag] = []
    for name in cleaned:
        tag = db.query(Tag).filter(Tag.user_id == user.id, Tag.name == name).one_or_none()
        if tag is None:
            tag = Tag(user_id=user.id, name=name)
            db.add(tag)
            db.flush()
        tags.append(tag)
    thought.tags = tags


def ensure_library_links(
    db: Session,
    user: User,
    library_id: UUID | None,
    collection_id: UUID | None,
) -> tuple[UUID | None, UUID | None]:
    if collection_id is not None:
        collection = get_collection_for(db, user, collection_id, ADD)
        if library_id is not None and collection.library_id != library_id:
            raise HTTPException(status_code=400, detail="Collection does not belong to that library")
        return collection.library_id, collection.id
    if library_id is not None:
        get_library_for(db, user, library_id, ADD)
    return library_id, None
