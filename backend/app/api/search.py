from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.deps import get_current_user
from app.models import Book, Chapter, Document, LearningItem, Library, Tag, Thought, User, Vocabulary
from app.services.embeddings import embed_text
from app.services.permissions import access_scope, allowed

router = APIRouter(tags=["search"])

SEARCH_TYPES = {"thought", "library", "document", "book", "chapter", "vocabulary", "learning"}


def _snippet(text: str | None, query: str) -> str:
    value = (text or "").strip()
    if not value:
        return ""
    needle = query.strip().lower()
    index = value.lower().find(needle)
    if index < 0:
        return value[:160]
    start = max(0, index - 48)
    end = min(len(value), index + len(needle) + 96)
    prefix = "…" if start else ""
    suffix = "…" if end < len(value) else ""
    return f"{prefix}{value[start:end]}{suffix}"


def _wanted(kind: str, types: set[str] | None) -> bool:
    return types is None or kind in types


@router.get("/search")
def global_search(
    q: str = Query(min_length=1, max_length=200),
    types: str | None = Query(default=None, max_length=120),
    mode: str = Query(default="hybrid", pattern="^(keyword|semantic|hybrid)$"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    query_text = q.strip()
    like = f"%{query_text}%"
    selected = {item.strip() for item in types.split(",") if item.strip() in SEARCH_TYPES} if types else None
    items: list[dict] = []

    if _wanted("thought", selected):
        thoughts = (
            db.query(Thought)
            .outerjoin(Thought.tags)
            .filter(
                access_scope(user, Thought, shared=True),
                or_(Thought.title.ilike(like), Thought.content.ilike(like), Tag.name.ilike(like)),
            )
            .order_by(Thought.updated_at.desc())
            .limit(12)
            .all()
        )
        seen: set[str] = set()
        for thought in allowed(db, user, thoughts):
            if str(thought.id) in seen:
                continue
            seen.add(str(thought.id))
            items.append(
                {
                    "type": "thought",
                    "id": str(thought.id),
                    "title": thought.title,
                    "snippet": _snippet(thought.content, query_text),
                    "href": f"/thoughts/{thought.id}",
                }
            )

    if _wanted("library", selected):
        for library in allowed(db, user, (
            db.query(Library)
            .filter(access_scope(user, Library, shared=True), or_(Library.name.ilike(like), Library.description.ilike(like)))
            .order_by(Library.last_opened_at.desc())
            .limit(8)
        ).all()):
            items.append(
                {
                    "type": "library",
                    "id": str(library.id),
                    "title": library.name,
                    "snippet": _snippet(library.description, query_text),
                    "href": f"/libraries/{library.id}",
                }
            )

    if _wanted("document", selected):
        for document in allowed(db, user, (
            db.query(Document)
            .filter(
                access_scope(user, Document, shared=True),
                or_(Document.title.ilike(like), Document.extracted_text.ilike(like), Document.original_filename.ilike(like)),
            )
            .order_by(Document.created_at.desc())
            .limit(8)
        ).all()):
            items.append(
                {
                    "type": "document",
                    "id": str(document.id),
                    "title": document.title,
                    "snippet": _snippet(document.extracted_text or document.original_filename, query_text),
                    "href": f"/documents/{document.id}",
                    "mode": "keyword",
                }
            )

    if _wanted("book", selected):
        for book in allowed(db, user, (
            db.query(Book)
            .filter(access_scope(user, Book), or_(Book.title.ilike(like), Book.description.ilike(like)))
            .order_by(Book.updated_at.desc())
            .limit(8)
        ).all()):
            items.append(
                {
                    "type": "book",
                    "id": str(book.id),
                    "title": book.title,
                    "snippet": _snippet(book.description, query_text),
                    "href": f"/books/{book.id}",
                }
            )

    if _wanted("chapter", selected):
        chapters = (
            db.query(Chapter)
            .join(Book, Book.id == Chapter.book_id)
            .filter(access_scope(user, Book), or_(Chapter.title.ilike(like), Chapter.content.ilike(like)))
            .limit(8)
        )
        for chapter in allowed(db, user, chapters.all()):
            items.append(
                {
                    "type": "chapter",
                    "id": str(chapter.id),
                    "title": chapter.title,
                    "snippet": _snippet(chapter.content, query_text),
                    "href": f"/books/{chapter.book_id}",
                }
            )

    if _wanted("vocabulary", selected):
        for word in allowed(db, user, (
            db.query(Vocabulary)
            .filter(
                access_scope(user, Vocabulary),
                or_(Vocabulary.word.ilike(like), Vocabulary.translation.ilike(like), Vocabulary.example.ilike(like)),
            )
            .limit(8)
        ).all()):
            items.append(
                {
                    "type": "vocabulary",
                    "id": str(word.id),
                    "title": word.word,
                    "snippet": _snippet(word.translation or word.example, query_text),
                    "href": "/learning",
                }
            )

    if _wanted("learning", selected):
        for item in allowed(db, user, (
            db.query(LearningItem)
            .filter(access_scope(user, LearningItem), or_(LearningItem.title.ilike(like), LearningItem.content.ilike(like)))
            .limit(8)
        ).all()):
            items.append(
                {
                    "type": "learning",
                    "id": str(item.id),
                    "title": item.title,
                    "snippet": _snippet(item.content, query_text),
                    "href": "/learning",
                }
            )

    embedding_kind = None
    if mode in {"semantic", "hybrid"} and _wanted("thought", selected):
        vector, embedding_kind = embed_text(query_text)
        nearest = (
            db.query(Thought)
            .filter(access_scope(user, Thought, shared=True), Thought.embedding.is_not(None))
            .order_by(Thought.embedding.cosine_distance(vector))
            .limit(8)
            .all()
        )
        seen = {item["id"] for item in items if item["type"] == "thought"}
        semantic_items = []
        for thought in allowed(db, user, nearest):
            if str(thought.id) in seen and mode == "hybrid":
                continue
            semantic_items.append(
                {
                    "type": "thought",
                    "id": str(thought.id),
                    "title": thought.title,
                    "snippet": _snippet(thought.content, query_text),
                    "href": f"/thoughts/{thought.id}",
                    "mode": "semantic",
                }
            )
        if mode == "semantic":
            items = semantic_items + [item for item in items if item["type"] != "thought"]
        else:
            items.extend(semantic_items)

    return {"query": query_text, "mode": mode, "embedding_kind": embedding_kind, "items": items, "total": len(items)}


@router.get("/search/suggestions")
def search_suggestions(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    thoughts = (
        db.query(Thought)
        .filter(access_scope(user, Thought))
        .order_by(Thought.updated_at.desc())
        .limit(5)
        .all()
    )
    libraries = (
        db.query(Library)
        .filter(access_scope(user, Library))
        .order_by(Library.last_opened_at.desc())
        .limit(4)
        .all()
    )
    books = db.query(Book).filter(access_scope(user, Book)).order_by(Book.updated_at.desc()).limit(3).all()
    thoughts, libraries, books = (allowed(db, user, rows) for rows in (thoughts, libraries, books))
    items = [
        *[{"type": "thought", "title": item.title, "href": f"/thoughts/{item.id}"} for item in thoughts if item.title],
        *[{"type": "library", "title": item.name, "href": f"/libraries/{item.id}"} for item in libraries],
        *[{"type": "book", "title": item.title, "href": f"/books/{item.id}"} for item in books],
    ]
    return {"items": items[:10]}
