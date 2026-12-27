from __future__ import annotations

import re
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


STOP_WORDS = {
    "the", "and", "for", "are", "was", "were", "what", "when", "where", "which", "who", "why", "how", "did", "does",
    "have", "has", "had", "about", "with", "from", "that", "this", "there", "you", "your", "can", "will", "would",
    "tell", "know", "into", "our", "his", "her", "its", "they", "them", "any", "some", "many", "much",
    "что", "как", "где", "когда", "кто", "почему", "какой", "какая", "какие", "это", "для", "или", "про", "мне",
    "мой", "моя", "мои", "был", "была", "было", "были", "есть", "чем", "сколько", "расскажи", "скажи", "его", "она",
    "nima", "qachon", "qayerda", "qayerga", "kim", "nega", "qanday", "qaysi", "uchun", "bilan", "haqida", "men",
    "mening", "bu", "shu", "edi", "bor", "nechta", "qancha", "ayt", "aytib", "ber", "ham", "yoki",
}
SEMANTIC_MIN_SIMILARITY = 0.35


def _keywords(query: str) -> list[str]:
    words = []
    for word in re.findall(r"[\w'‘’ʻ]+", query.lower()):
        word = word.strip("'‘’ʻ")
        if len(word) < 3 or word in STOP_WORDS or word in words:
            continue
        words.append(word)
    return words[:12]


def _stem(word: str) -> str:
    # A short prefix also matches inflected Russian and Uzbek forms.
    return word if len(word) <= 5 else word[: max(5, len(word) - 3)]


def retrieve_notes(db: Session, user: User, query: str, *, limit: int = 5) -> list[dict]:
    """Return only this user's notes that are relevant to the query."""
    text = query.strip()
    if not text:
        return []
    keywords = _keywords(text)
    scored: dict[UUID, tuple[float, Thought]] = {}

    if keywords:
        stems = [_stem(word) for word in keywords]
        conditions = []
        for stem in stems:
            pattern = "%" + stem.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
            conditions += [Thought.title.ilike(pattern, escape="\\"), Thought.content.ilike(pattern, escape="\\")]
        candidates = (
            db.query(Thought)
            .filter(Thought.user_id == user.id, or_(*conditions))
            .order_by(Thought.updated_at.desc())
            .limit(200)
            .all()
        )
        for thought in candidates:
            haystack = f"{thought.title}\n{thought.content}".lower()
            matches = sum(1 for stem in stems if stem in haystack)
            if matches:
                scored[thought.id] = (matches / len(stems), thought)

    vector, kind = embed_text(text)
    if kind == "provider":
        distance = Thought.embedding.cosine_distance(vector)
        nearest = (
            db.query(Thought, distance.label("distance"))
            .filter(Thought.user_id == user.id, Thought.embedding.is_not(None), Thought.embedding_kind == kind)
            .order_by(distance)
            .limit(limit)
            .all()
        )
        for thought, gap in nearest:
            similarity = 1 - float(gap)
            if similarity >= SEMANTIC_MIN_SIMILARITY:
                previous = scored.get(thought.id, (0.0, thought))[0]
                scored[thought.id] = (previous + similarity, thought)

    ranked = sorted(scored.values(), key=lambda item: item[0], reverse=True)[:limit]
    results = []
    for score, thought in ranked:
        if thought.user_id != user.id:
            continue
        source = _source("thought", thought.id, thought.title, thought.content, f"/thoughts/{thought.id}", score)
        source["content"] = (thought.content or "")[:2000]
        results.append(source)
    return results


def context_block(sources: list[dict]) -> str:
    if not sources:
        return "No saved materials matched this question."
    lines = []
    for index, source in enumerate(sources, start=1):
        lines.append(f"[{index}] ({source['type']}) {source['title']}: {source['snippet']}")
    return "\n".join(lines)
