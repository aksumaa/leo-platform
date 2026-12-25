from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.deps import get_current_user
from app.models import Book, KnowledgeLink, LearningItem, Library, Thought, User
from app.schemas import KnowledgeLinkCreate

router = APIRouter(prefix="/graph", tags=["graph"])

NODE_TYPES = {"thought", "memory", "library", "book", "learning"}


def _owned(db: Session, user: User, kind: str, item_id: UUID) -> bool:
    if kind in {"thought", "memory"}:
        thought = db.get(Thought, item_id)
        return bool(thought and thought.user_id == user.id)
    if kind == "library":
        library = db.get(Library, item_id)
        return bool(library and library.user_id == user.id)
    if kind == "book":
        book = db.get(Book, item_id)
        return bool(book and book.user_id == user.id)
    if kind == "learning":
        item = db.get(LearningItem, item_id)
        return bool(item and item.user_id == user.id)
    return False


@router.get("")
def knowledge_graph(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    nodes: list[dict] = []
    edges: list[dict] = []
    thoughts = db.query(Thought).filter(Thought.user_id == user.id).order_by(Thought.updated_at.desc()).limit(40).all()
    for thought in thoughts:
        kind = "memory" if thought.content_type == "memory" else "thought"
        nodes.append({"id": str(thought.id), "type": kind, "title": thought.title, "href": f"/thoughts/{thought.id}"})
        if thought.library_id:
            edges.append(
                {
                    "id": f"in-{thought.id}",
                    "source": str(thought.id),
                    "target": str(thought.library_id),
                    "relation": "stored in",
                    "origin": "structure",
                }
            )
    for library in db.query(Library).filter(Library.user_id == user.id).limit(20):
        nodes.append({"id": str(library.id), "type": "library", "title": library.name, "href": f"/libraries/{library.id}"})
    for book in db.query(Book).filter(Book.user_id == user.id).limit(12):
        nodes.append({"id": str(book.id), "type": "book", "title": book.title, "href": f"/books/{book.id}"})
        for material in book.materials:
            if material.thought_id:
                edges.append(
                    {
                        "id": f"book-{material.id}",
                        "source": str(material.thought_id),
                        "target": str(book.id),
                        "relation": "used in",
                        "origin": "structure",
                    }
                )
    for item in db.query(LearningItem).filter(LearningItem.user_id == user.id).limit(12):
        nodes.append({"id": str(item.id), "type": "learning", "title": item.title, "href": "/learning"})

    links = db.query(KnowledgeLink).filter(KnowledgeLink.user_id == user.id).all()
    for link in links:
        edges.append(
            {
                "id": str(link.id),
                "source": str(link.source_id),
                "target": str(link.target_id),
                "relation": link.relation,
                "origin": link.origin,
            }
        )
    return {"nodes": nodes, "edges": edges}


@router.get("/suggestions")
def suggestions(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    thoughts = db.query(Thought).filter(Thought.user_id == user.id).order_by(Thought.updated_at.desc()).limit(30).all()
    saved = {
        (str(link.source_id), str(link.target_id))
        for link in db.query(KnowledgeLink).filter(KnowledgeLink.user_id == user.id)
    }
    items = []
    for index, left in enumerate(thoughts):
        left_words = {word.lower() for word in left.title.split() if len(word) > 3}
        for right in thoughts[index + 1 :]:
            right_words = {word.lower() for word in right.title.split() if len(word) > 3}
            shared = left_words & right_words
            if not shared:
                continue
            pair = (str(left.id), str(right.id))
            if pair in saved or (pair[1], pair[0]) in saved:
                continue
            items.append(
                {
                    "source_type": "thought",
                    "source_id": str(left.id),
                    "source_title": left.title,
                    "target_type": "thought",
                    "target_id": str(right.id),
                    "target_title": right.title,
                    "relation": f"shared words: {', '.join(sorted(shared)[:3])}",
                    "origin": "suggested",
                }
            )
            if len(items) >= 8:
                return {"items": items}
    return {"items": items}


@router.post("/links", status_code=status.HTTP_201_CREATED)
def save_link(payload: KnowledgeLinkCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    if payload.source_type not in NODE_TYPES or payload.target_type not in NODE_TYPES:
        raise HTTPException(status_code=400, detail="Unsupported connection type")
    if not _owned(db, user, payload.source_type, payload.source_id) or not _owned(db, user, payload.target_type, payload.target_id):
        raise HTTPException(status_code=404, detail="Connection target not found")
    link = KnowledgeLink(
        user_id=user.id,
        source_type=payload.source_type,
        source_id=payload.source_id,
        target_type=payload.target_type,
        target_id=payload.target_id,
        relation=payload.relation[:80],
        origin="user",
    )
    db.add(link)
    db.commit()
    db.refresh(link)
    return {"id": str(link.id)}


@router.delete("/links/{link_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_link(link_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> None:
    link = db.get(KnowledgeLink, link_id)
    if link is None or link.user_id != user.id:
        raise HTTPException(status_code=404, detail="Connection not found")
    db.delete(link)
    db.commit()
