from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models import Book, Collection, Document, Library, Tag, Thought, User


def not_found(detail: str = "Not found") -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail)


def get_owned_library(db: Session, user: User, library_id: UUID) -> Library:
    library = db.get(Library, library_id)
    if library is None or library.user_id != user.id:
        raise not_found("Library not found")
    return library


def get_owned_collection(db: Session, user: User, collection_id: UUID) -> Collection:
    collection = db.get(Collection, collection_id)
    if collection is None:
        raise not_found("Collection not found")
    library = db.get(Library, collection.library_id)
    if library is None or library.user_id != user.id:
        raise not_found("Collection not found")
    return collection


def get_owned_thought(db: Session, user: User, thought_id: UUID) -> Thought:
    thought = db.get(Thought, thought_id)
    if thought is None or thought.user_id != user.id:
        raise not_found("Thought not found")
    return thought


def get_owned_document(db: Session, user: User, document_id: UUID) -> Document:
    document = db.get(Document, document_id)
    if document is None or document.user_id != user.id:
        raise not_found("Document not found")
    return document


def get_owned_book(db: Session, user: User, book_id: UUID) -> Book:
    book = db.get(Book, book_id)
    if book is None or book.user_id != user.id:
        raise not_found("Book not found")
    return book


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
        collection = get_owned_collection(db, user, collection_id)
        if library_id is not None and collection.library_id != library_id:
            raise HTTPException(status_code=400, detail="Collection does not belong to that library")
        return collection.library_id, collection.id
    if library_id is not None:
        get_owned_library(db, user, library_id)
    return library_id, None
