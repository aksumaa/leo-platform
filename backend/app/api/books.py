from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload

from app.api.helpers import get_owned_book, get_owned_document, get_owned_thought
from app.core.database import get_db
from app.deps import get_current_user
from app.models import Book, BookMaterial, Chapter, ChapterVersion, User
from app.services.permissions import access_scope
from app.schemas import (
    BookCreate,
    BookMaterialCreate,
    BookMaterialOut,
    BookOut,
    BookUpdate,
    ChapterCreate,
    ChapterOut,
    ChapterReorder,
    ChapterUpdate,
)

router = APIRouter(prefix="/books", tags=["books"])


def _book_query(db: Session):
    return db.query(Book).options(selectinload(Book.chapters), selectinload(Book.materials))


@router.post("", response_model=BookOut, status_code=status.HTTP_201_CREATED)
def create_book(payload: BookCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> Book:
    book = Book(user_id=user.id, **payload.model_dump())
    db.add(book)
    db.commit()
    return _book_query(db).filter(Book.id == book.id).one()


@router.get("", response_model=list[BookOut])
def list_books(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[Book]:
    return _book_query(db).filter(access_scope(user, Book)).order_by(Book.updated_at.desc()).all()


@router.get("/{book_id}", response_model=BookOut)
def get_book(book_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> Book:
    get_owned_book(db, user, book_id)
    return _book_query(db).filter(Book.id == book_id).one()


@router.put("/{book_id}", response_model=BookOut)
def update_book(
    book_id: UUID,
    payload: BookUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Book:
    book = get_owned_book(db, user, book_id)
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(book, key, value)
    db.commit()
    return _book_query(db).filter(Book.id == book.id).one()


@router.delete("/{book_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_book(book_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> None:
    book = get_owned_book(db, user, book_id)
    db.delete(book)
    db.commit()


@router.post("/{book_id}/chapters", response_model=ChapterOut, status_code=status.HTTP_201_CREATED)
def create_chapter(
    book_id: UUID,
    payload: ChapterCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Chapter:
    get_owned_book(db, user, book_id)
    position = payload.position
    if position is None:
        last = db.query(Chapter).filter(Chapter.book_id == book_id).order_by(Chapter.position.desc()).first()
        position = 0 if last is None else last.position + 1
    if payload.parent_id:
        parent = db.get(Chapter, payload.parent_id)
        if parent is None or parent.book_id != book_id:
            raise HTTPException(status_code=404, detail="Parent chapter not found")
    chapter = Chapter(
        book_id=book_id,
        parent_id=payload.parent_id,
        title=payload.title,
        content=payload.content,
        position=position,
    )
    db.add(chapter)
    db.commit()
    db.refresh(chapter)
    return chapter


@router.put("/{book_id}/chapters/{chapter_id}", response_model=ChapterOut)
def update_chapter(
    book_id: UUID,
    chapter_id: UUID,
    payload: ChapterUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Chapter:
    get_owned_book(db, user, book_id)
    chapter = db.get(Chapter, chapter_id)
    if chapter is None or chapter.book_id != book_id:
        raise HTTPException(status_code=404, detail="Chapter not found")
    db.add(ChapterVersion(chapter_id=chapter.id, title=chapter.title, content=chapter.content))
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(chapter, key, value)
    db.commit()
    db.refresh(chapter)
    return chapter


@router.put("/{book_id}/chapters/{chapter_id}/autosave", response_model=ChapterOut)
def autosave_chapter(
    book_id: UUID,
    chapter_id: UUID,
    payload: ChapterUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Chapter:
    return update_chapter(book_id, chapter_id, payload, db, user)


@router.delete("/{book_id}/chapters/{chapter_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_chapter(
    book_id: UUID,
    chapter_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    get_owned_book(db, user, book_id)
    chapter = db.get(Chapter, chapter_id)
    if chapter is None or chapter.book_id != book_id:
        raise HTTPException(status_code=404, detail="Chapter not found")
    db.delete(chapter)
    db.commit()


@router.post("/{book_id}/chapters/reorder", response_model=list[ChapterOut])
def reorder_chapters(
    book_id: UUID,
    payload: ChapterReorder,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[Chapter]:
    get_owned_book(db, user, book_id)
    chapters = db.query(Chapter).filter(Chapter.book_id == book_id).all()
    by_id = {chapter.id: chapter for chapter in chapters}
    if set(payload.chapter_ids) != set(by_id):
        raise HTTPException(status_code=400, detail="Reorder list must include every chapter")
    # Temporary positions avoid unique constraint collisions.
    for index, chapter_id in enumerate(payload.chapter_ids):
        by_id[chapter_id].position = -(index + 1)
    db.flush()
    for index, chapter_id in enumerate(payload.chapter_ids):
        by_id[chapter_id].position = index
    db.commit()
    return db.query(Chapter).filter(Chapter.book_id == book_id).order_by(Chapter.position.asc()).all()


@router.post("/{book_id}/materials", response_model=BookMaterialOut, status_code=status.HTTP_201_CREATED)
def attach_material(
    book_id: UUID,
    payload: BookMaterialCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> BookMaterial:
    get_owned_book(db, user, book_id)
    if payload.thought_id is None and payload.document_id is None:
        raise HTTPException(status_code=400, detail="Attach a thought or a document")
    if payload.thought_id:
        get_owned_thought(db, user, payload.thought_id)
    if payload.document_id:
        get_owned_document(db, user, payload.document_id)
    material = BookMaterial(book_id=book_id, thought_id=payload.thought_id, document_id=payload.document_id)
    db.add(material)
    db.commit()
    db.refresh(material)
    return material


@router.delete("/{book_id}/materials/{material_id}", status_code=status.HTTP_204_NO_CONTENT)
def detach_material(
    book_id: UUID,
    material_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    get_owned_book(db, user, book_id)
    material = db.get(BookMaterial, material_id)
    if material is None or material.book_id != book_id:
        raise HTTPException(status_code=404, detail="Material not found")
    db.delete(material)
    db.commit()
