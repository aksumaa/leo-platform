from __future__ import annotations

from uuid import UUID

from sqlalchemy import or_
from sqlalchemy.orm import Session, selectinload

from app.models import Book, Chapter, Document, LearningItem, Library, Thought, User, Vocabulary
from app.services.embeddings import embed_text


def _source(kind: str, item_id: UUID, title: str, snippet: str, href: str, score: float | None = None) -> dict:
    payload = {
        "type": kind,
        "id": str(item_id),
        "title": title,
        "snippet": (snippet or "")[:280],
        "href": href,
        "origin": "retrieved",
    }
    if score is not None:
        payload["score"] = round(score, 4)
    return payload


def retrieve(db: Session, user: User, query: str, *, library_id: UUID | None = None, limit: int = 8) -> list[dict]:
    text = query.strip()
    if not text:
        return []
    like = f"%{text}%"
    hits: list[dict] = []

    thought_query = db.query(Thought).options(selectinload(Thought.tags)).filter(Thought.user_id == user.id)
    if library_id:
        thought_query = thought_query.filter(Thought.library_id == library_id)
    thoughts = (
        thought_query.filter(or_(Thought.title.ilike(like), Thought.content.ilike(like)))
        .order_by(Thought.updated_at.desc())
        .limit(limit)
        .all()
    )
    for thought in thoughts:
        hits.append(_source("thought", thought.id, thought.title, thought.content, f"/thoughts/{thought.id}"))

    vector, _kind = embed_text(text)
    nearest = (
        db.query(Thought)
        .filter(Thought.user_id == user.id, Thought.embedding.is_not(None))
        .order_by(Thought.embedding.cosine_distance(vector))
        .limit(limit)
        .all()
    )
    seen = {item["id"] for item in hits}
    for thought in nearest:
        if str(thought.id) in seen:
            continue
        if library_id and thought.library_id != library_id:
            continue
        hits.append(_source("thought", thought.id, thought.title, thought.content, f"/thoughts/{thought.id}"))
        seen.add(str(thought.id))

    if not library_id:
        for library in (
            db.query(Library)
            .filter(Library.user_id == user.id, or_(Library.name.ilike(like), Library.description.ilike(like)))
            .limit(4)
        ):
            hits.append(_source("library", library.id, library.name, library.description, f"/libraries/{library.id}"))
        for document in (
            db.query(Document)
            .filter(
                Document.user_id == user.id,
                or_(Document.title.ilike(like), Document.extracted_text.ilike(like)),
            )
            .limit(4)
        ):
            hits.append(
                _source(
                    "document",
                    document.id,
                    document.title,
                    document.extracted_text or document.original_filename,
                    f"/documents/{document.id}",
                )
            )
        for book in db.query(Book).filter(Book.user_id == user.id, or_(Book.title.ilike(like), Book.description.ilike(like))).limit(3):
            hits.append(_source("book", book.id, book.title, book.description, f"/books/{book.id}"))
        chapters = (
            db.query(Chapter)
            .join(Book, Book.id == Chapter.book_id)
            .filter(Book.user_id == user.id, or_(Chapter.title.ilike(like), Chapter.content.ilike(like)))
            .limit(3)
        )
        for chapter in chapters:
            hits.append(_source("chapter", chapter.id, chapter.title, chapter.content, f"/books/{chapter.book_id}"))
        for word in (
            db.query(Vocabulary)
            .filter(Vocabulary.user_id == user.id, or_(Vocabulary.word.ilike(like), Vocabulary.translation.ilike(like)))
            .limit(3)
        ):
            hits.append(_source("vocabulary", word.id, word.word, word.definition or word.example, "/learning"))
        for item in (
            db.query(LearningItem)
            .filter(LearningItem.user_id == user.id, or_(LearningItem.title.ilike(like), LearningItem.content.ilike(like)))
            .limit(3)
        ):
            hits.append(_source("learning", item.id, item.title, item.content, "/learning"))

    return hits[:12]


def context_block(sources: list[dict]) -> str:
    if not sources:
        return "No saved materials matched this question."
    lines = []
    for index, source in enumerate(sources, start=1):
        lines.append(f"[{index}] ({source['type']}) {source['title']}: {source['snippet']}")
    return "\n".join(lines)
