from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.helpers import (
    get_owned_collection,
    get_owned_document,
    get_owned_library,
    get_owned_thought,
)
from app.core.database import get_db
from app.deps import get_current_user
from app.models import Collection, Library, User
from app.schemas import (
    CollectionCreate,
    CollectionOut,
    CollectionUpdate,
    LibraryCreate,
    LibraryOut,
    LibraryUpdate,
    MaterialAssign,
    MaterialMove,
)

router = APIRouter(tags=["libraries"])


@router.post("/libraries", response_model=LibraryOut, status_code=status.HTTP_201_CREATED)
def create_library(
    payload: LibraryCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Library:
    data = payload.model_dump()
    if data.get("visibility") not in {"private", "unlisted"}:
        raise HTTPException(status_code=400, detail="Libraries stay private to your account")
    library = Library(user_id=user.id, **data)
    db.add(library)
    db.commit()
    db.refresh(library)
    return library


@router.get("/libraries", response_model=list[LibraryOut])
def list_libraries(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[Library]:
    return (
        db.query(Library)
        .filter(Library.user_id == user.id)
        .order_by(Library.last_opened_at.desc())
        .all()
    )


@router.get("/libraries/{library_id}", response_model=LibraryOut)
def get_library(
    library_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Library:
    library = get_owned_library(db, user, library_id)
    library.last_opened_at = datetime.now(UTC)
    db.commit()
    db.refresh(library)
    return library


@router.put("/libraries/{library_id}", response_model=LibraryOut)
def update_library(
    library_id: UUID,
    payload: LibraryUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Library:
    library = get_owned_library(db, user, library_id)
    data = payload.model_dump(exclude_unset=True)
    if data.get("visibility") and data["visibility"] not in {"private", "unlisted"}:
        raise HTTPException(status_code=400, detail="Libraries stay private to your account")
    for key, value in data.items():
        setattr(library, key, value)
    db.commit()
    db.refresh(library)
    return library


@router.delete("/libraries/{library_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_library(
    library_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    library = get_owned_library(db, user, library_id)
    if library.kind == "inbox":
        raise HTTPException(status_code=400, detail="Inbox cannot be deleted")
    db.delete(library)
    db.commit()


@router.get("/libraries/{library_id}/collections", response_model=list[CollectionOut])
def list_collections(
    library_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[Collection]:
    get_owned_library(db, user, library_id)
    return db.query(Collection).filter(Collection.library_id == library_id).order_by(Collection.created_at.asc()).all()


@router.post("/libraries/{library_id}/collections", response_model=CollectionOut, status_code=status.HTTP_201_CREATED)
def create_collection(
    library_id: UUID,
    payload: CollectionCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Collection:
    get_owned_library(db, user, library_id)
    collection = Collection(library_id=library_id, **payload.model_dump())
    db.add(collection)
    db.commit()
    db.refresh(collection)
    return collection


@router.put("/collections/{collection_id}", response_model=CollectionOut)
def update_collection(
    collection_id: UUID,
    payload: CollectionUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Collection:
    collection = get_owned_collection(db, user, collection_id)
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(collection, key, value)
    db.commit()
    db.refresh(collection)
    return collection


@router.delete("/collections/{collection_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_collection(
    collection_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    collection = get_owned_collection(db, user, collection_id)
    db.delete(collection)
    db.commit()


@router.post("/libraries/{library_id}/materials")
def add_materials(
    library_id: UUID,
    payload: MaterialAssign,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    get_owned_library(db, user, library_id)
    if payload.collection_id:
        collection = get_owned_collection(db, user, payload.collection_id)
        if collection.library_id != library_id:
            raise HTTPException(status_code=400, detail="Collection does not belong to that library")
    for thought_id in payload.thought_ids:
        thought = get_owned_thought(db, user, thought_id)
        thought.library_id = library_id
        thought.collection_id = payload.collection_id
    for document_id in payload.document_ids:
        document = get_owned_document(db, user, document_id)
        document.library_id = library_id
        document.collection_id = payload.collection_id
    db.commit()
    return {"library_id": library_id, "moved_thoughts": len(payload.thought_ids), "moved_documents": len(payload.document_ids)}


@router.post("/materials/move")
def move_materials(
    payload: MaterialMove,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    get_owned_library(db, user, payload.target_library_id)
    if payload.target_collection_id:
        collection = get_owned_collection(db, user, payload.target_collection_id)
        if collection.library_id != payload.target_library_id:
            raise HTTPException(status_code=400, detail="Collection does not belong to that library")
    for thought_id in payload.thought_ids:
        thought = get_owned_thought(db, user, thought_id)
        thought.library_id = payload.target_library_id
        thought.collection_id = payload.target_collection_id
    for document_id in payload.document_ids:
        document = get_owned_document(db, user, document_id)
        document.library_id = payload.target_library_id
        document.collection_id = payload.target_collection_id
    db.commit()
    return {
        "target_library_id": payload.target_library_id,
        "moved_thoughts": len(payload.thought_ids),
        "moved_documents": len(payload.document_ids),
    }
