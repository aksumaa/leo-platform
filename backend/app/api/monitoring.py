from datetime import timedelta

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services import monitoring, rate_limit

router = APIRouter(tags=["monitoring"])

KINDS = {"Error", "TypeError", "ReferenceError", "RangeError", "SyntaxError", "ChunkLoadError", "ApiError", "RequestTimeoutError"}
PAGES = {
    "", "admin", "assistant", "books", "coins", "connections", "dashboard", "documents", "explore", "favorites",
    "forgot-password", "invite", "knowledge", "learning", "libraries", "login", "memories", "onboarding", "privacy",
    "recent", "reset-password", "search", "settings", "signup", "terms", "thoughts",
}


class ClientError(BaseModel):
    kind: str = Field(max_length=60)
    page: str = Field(max_length=60)
    frame: str = Field(default="", max_length=120, pattern=r"^([A-Za-z0-9_.~\-]{1,100}:\d{1,7}:\d{1,8})?$")


@router.post("/client-errors", status_code=204)
def client_error(payload: ClientError, request: Request, db: Session = Depends(get_db)) -> None:
    if rate_limit.hit(db, f"client-error:{rate_limit.client_ip(request)}", 10, timedelta(hours=1)):
        return
    kind = payload.kind if payload.kind in KINDS else "Error"
    page = payload.page if payload.page in PAGES else "other"
    monitoring.record("client", f"{kind} /{page} {payload.frame}".strip())


@router.get("/health/ready")
def ready(db: Session = Depends(get_db)) -> JSONResponse:
    """For uptime checks: fails when the database cannot be reached."""
    db.execute(text("SELECT 1"))
    return JSONResponse({"status": "ok", "database": True}, headers={"Cache-Control": "no-store"})
