from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.helpers import (
    get_collection_for,
    get_library_for,
    get_owned_collection,
    get_owned_document,
    get_owned_library,
    get_owned_thought,
)
from app.core.database import get_db
from app.deps import get_current_user
from app.models import Collection, Library, LibraryInvite, User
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

from app.services.permissions import ADD, SHARED_VISIBILITIES, VISIBILITIES, access_scope
from app.services.sharing import drop_lost_saves, libraries_out, library_out

router = APIRouter(tags=["libraries"])


def check_visibility(visibility: str, kind: str, confirmed: bool) -> None:
    if visibility not in VISIBILITIES:
        raise HTTPException(status_code=400, detail="Choose private, selected or public")
    if kind == "inbox" and visibility in SHARED_VISIBILITIES:
        raise HTTPException(status_code=400, detail="Inbox cannot be shared")
    if visibility == "public" and not confirmed:
        raise HTTPException(status_code=400, detail="Confirm before making this library public")


@router.post("/libraries", response_model=LibraryOut, status_code=status.HTTP_201_CREATED)
def create_library(
    payload: LibraryCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> LibraryOut:
    data = payload.model_dump()
    confirmed = data.pop("confirm_public")
    check_visibility(data["visibility"], data["kind"], confirmed)
    library = Library(user_id=user.id, **data)
    db.add(library)
    db.commit()
    db.refresh(library)
    return library_out(db, user, library)


@router.get("/libraries", response_model=list[LibraryOut])
def list_libraries(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[LibraryOut]:
    rows = db.query(Library).filter(access_scope(user, Library)).order_by(Library.last_opened_at.desc()).all()
    return libraries_out(db, user, rows)


@router.get("/libraries/{library_id}", response_model=LibraryOut)
def get_library(
    library_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> LibraryOut:
    library = get_library_for(db, user, library_id)
    if library.user_id == user.id:
        library.last_opened_at = datetime.now(UTC)
        db.commit()
        db.refresh(library)
    return library_out(db, user, library)


@router.put("/libraries/{library_id}", response_model=LibraryOut)
def update_library(
    library_id: UUID,
    payload: LibraryUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> LibraryOut:
    library = get_owned_library(db, user, library_id)
    data = payload.model_dump(exclude_unset=True)
    confirmed = data.pop("confirm_public", False)
    if "visibility" in data and data["visibility"] is None:
        data.pop("visibility")
    previous = library.visibility
    visibility = data.get("visibility", previous)
    kind = data.get("kind") or library.kind
    if visibility != previous or kind != library.kind:
        check_visibility(visibility, kind, confirmed or previous == "public")
    for key, value in data.items():
        setattr(library, key, value)
    if visibility != previous:
        if visibility not in SHARED_VISIBILITIES:
            db.query(LibraryInvite).filter(LibraryInvite.library_id == library.id, LibraryInvite.revoked_at.is_(None)).update(
                {LibraryInvite.revoked_at: datetime.now(UTC)}, synchronize_session=False
            )
        drop_lost_saves(db, library)
    db.commit()
    db.refresh(library)
    return library_out(db, user, library)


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
    get_library_for(db, user, library_id)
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
    get_library_for(db, user, library_id, ADD)
    if payload.collection_id:
        collection = get_collection_for(db, user, payload.collection_id, ADD)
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
    get_library_for(db, user, payload.target_library_id, ADD)
    if payload.target_collection_id:
        collection = get_collection_for(db, user, payload.target_collection_id, ADD)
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
