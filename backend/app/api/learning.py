from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.deps import get_current_user
from app.services.permissions import OWN, access_scope, can_access
from app.services.retrieval import conversation_out
from app.models import AIConversation, AIMessage, LearningItem, User, Vocabulary
from app.schemas import (
    ConversationCreate,
    ConversationOut,
    LearningCreate,
    LearningOut,
    LearningUpdate,
    MessageCreate,
    MessageOut,
    VocabularyCreate,
    VocabularyOut,
    VocabularyUpdate,
)

router = APIRouter(tags=["learning"])


@router.post("/learning-items", response_model=LearningOut, status_code=status.HTTP_201_CREATED)
def create_learning(payload: LearningCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = LearningItem(user_id=user.id, **payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.get("/learning-items", response_model=list[LearningOut])
def list_learning(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return db.query(LearningItem).filter(access_scope(user, LearningItem)).order_by(LearningItem.created_at.desc()).all()


@router.put("/learning-items/{item_id}", response_model=LearningOut)
def update_learning(
    item_id: UUID,
    payload: LearningUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = db.get(LearningItem, item_id)
    if not can_access(db, user, item, OWN):
        raise HTTPException(status_code=404, detail="Learning item not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, key, value)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/learning-items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_learning(item_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> None:
    item = db.get(LearningItem, item_id)
    if not can_access(db, user, item, OWN):
        raise HTTPException(status_code=404, detail="Learning item not found")
    db.delete(item)
    db.commit()


@router.post("/vocabulary", response_model=VocabularyOut, status_code=status.HTTP_201_CREATED)
def create_vocab(payload: VocabularyCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    item = Vocabulary(user_id=user.id, **payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.get("/vocabulary", response_model=list[VocabularyOut])
def list_vocab(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return db.query(Vocabulary).filter(access_scope(user, Vocabulary)).order_by(Vocabulary.created_at.desc()).all()


@router.put("/vocabulary/{item_id}", response_model=VocabularyOut)
def update_vocab(
    item_id: UUID,
    payload: VocabularyUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    item = db.get(Vocabulary, item_id)
    if not can_access(db, user, item, OWN):
        raise HTTPException(status_code=404, detail="Vocabulary item not found")
    data = payload.model_dump(exclude_unset=True)
    if data.get("difficulty") == "review":
        item.next_review_at = datetime.now(UTC) + timedelta(days=3)
    for key, value in data.items():
        setattr(item, key, value)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/vocabulary/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_vocab(item_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> None:
    item = db.get(Vocabulary, item_id)
    if not can_access(db, user, item, OWN):
        raise HTTPException(status_code=404, detail="Vocabulary item not found")
    db.delete(item)
    db.commit()


@router.post("/conversations", response_model=ConversationOut, status_code=status.HTTP_201_CREATED)
def create_conversation(
    payload: ConversationCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    conversation = AIConversation(user_id=user.id, title=payload.title)
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    return conversation


@router.get("/conversations", response_model=list[ConversationOut])
def list_conversations(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = (
        db.query(AIConversation)
        .options(selectinload(AIConversation.messages))
        .filter(access_scope(user, AIConversation))
        .order_by(AIConversation.created_at.desc())
        .all()
    )
    return [conversation_out(db, user, row) for row in rows]


@router.post("/conversations/{conversation_id}/messages", response_model=MessageOut, status_code=status.HTTP_201_CREATED)
def add_message(
    conversation_id: UUID,
    payload: MessageCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    conversation = db.get(AIConversation, conversation_id)
    if not can_access(db, user, conversation, OWN):
        raise HTTPException(status_code=404, detail="Conversation not found")
    message = AIMessage(conversation_id=conversation.id, role=payload.role, content=payload.content)
    db.add(message)
    db.commit()
    db.refresh(message)
    return message
