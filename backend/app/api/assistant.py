from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.database import get_db
from app.deps import get_current_user
from app.models import AIConversation, AIMessage, User
from app.schemas import AssistantAsk, ConversationOut
from app.services.ai import complete
from app.services.retrieval import context_block, retrieve

router = APIRouter(prefix="/assistant", tags=["assistant"])


@router.get("/status")
def assistant_status() -> dict:
    settings = get_settings()
    return {
        "generation_configured": settings.ai_configured,
        "transcription_configured": settings.transcription_configured,
        "provider": settings.ai_provider if settings.ai_configured else None,
    }


@router.post("/ask", response_model=ConversationOut)
def ask(payload: AssistantAsk, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> AIConversation:
    if payload.conversation_id:
        conversation = db.get(AIConversation, payload.conversation_id)
        if conversation is None or conversation.user_id != user.id:
            raise HTTPException(status_code=404, detail="Conversation not found")
    else:
        conversation = AIConversation(user_id=user.id, title=payload.message.strip()[:48] or "Conversation")
        db.add(conversation)
        db.flush()

    sources = retrieve(db, user, payload.message, library_id=payload.library_id)
    db.add(AIMessage(conversation_id=conversation.id, role="user", content=payload.message.strip(), kind="message", sources=[]))

    settings = get_settings()
    if settings.ai_configured:
        answer = complete(
            [
                {
                    "role": "user",
                    "content": (
                        f"Question: {payload.message.strip()}\n\n"
                        f"Retrieved personal materials:\n{context_block(sources)}\n\n"
                        "Answer from those materials. Cite source numbers when you use them."
                    ),
                }
            ]
        )
        kind = "generated"
    else:
        if sources:
            answer = (
                "Generation is not configured, so LEO will not invent an answer. "
                "These saved materials match your question."
            )
        else:
            answer = (
                "Generation is not configured, and no saved materials matched this question. "
                "LEO will not invent an answer."
            )
        kind = "retrieved"

    db.add(
        AIMessage(
            conversation_id=conversation.id,
            role="assistant",
            content=answer,
            kind=kind,
            sources=sources,
        )
    )
    db.commit()
    return (
        db.query(AIConversation)
        .options(selectinload(AIConversation.messages))
        .filter(AIConversation.id == conversation.id)
        .one()
    )
