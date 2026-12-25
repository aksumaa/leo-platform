from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, selectinload

from app.api.helpers import (
    ensure_library_links,
    get_owned_document,
    get_owned_thought,
    sync_tags,
    thought_out,
)
from app.core.database import get_db
from app.core.redis import cache_delete_prefix
from app.deps import get_current_user
from app.models import Tag, Thought, User
from app.schemas import Page, ThoughtCreate, ThoughtOut, ThoughtUpdate
from app.services.embeddings import embed_text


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
    query = db.query(Thought).options(selectinload(Thought.tags)).filter(Thought.user_id == user.id)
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
        query.order_by(Thought.updated_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return {"items": [thought_out(item) for item in items], "total": total, "page": page, "page_size": page_size}


@router.get("/{thought_id}", response_model=ThoughtOut)
def get_thought(
    thought_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    thought = get_owned_thought(db, user, thought_id)
    return thought_out(thought)


@router.put("/{thought_id}", response_model=ThoughtOut)
def update_thought(
    thought_id: UUID,
    payload: ThoughtUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    thought = get_owned_thought(db, user, thought_id)
    data = payload.model_dump(exclude_unset=True)
    tags = data.pop("tags", None)
    if "library_id" in data or "collection_id" in data:
        library_id = data.get("library_id", thought.library_id)
        collection_id = data.get("collection_id", thought.collection_id)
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
    thought = get_owned_thought(db, user, thought_id)
    db.delete(thought)
    db.commit()
    cache_delete_prefix(f"thoughts:{user.id}:")
