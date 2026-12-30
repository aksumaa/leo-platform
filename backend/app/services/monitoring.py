"""Built-in error monitoring: one log line per error plus a capped record shown in the admin panel.

Records hold the error type, route template and code location only. Messages, query strings,
request bodies and user ids are never stored, because they can contain private content.
"""

import json
import logging
import re
import traceback
from datetime import UTC, datetime, timedelta
from pathlib import Path

from sqlalchemy import delete, func, select, text
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.core.database import engine
from app.models import AdminAuditLog

ACTIONS = {"server": "error_server", "client": "error_client"}
PER_HOUR = 100
KEEP = timedelta(days=30)
APP_DIR = Path(__file__).resolve().parents[1]

logger = logging.getLogger("leo.monitor")
logger.propagate = False
if not logger.handlers:
    logger.addHandler(logging.StreamHandler())
logger.setLevel(logging.ERROR)


def record(source: str, detail: str) -> None:
    detail = detail[:300]
    logger.error(json.dumps({"leo_error": source, "detail": detail}))
    try:
        now = datetime.now(UTC)
        action = ACTIONS[source]
        with Session(bind=engine) as db:
            db.execute(text("SET LOCAL lock_timeout = '2s'"))
            recent = db.scalar(
                select(func.count()).select_from(AdminAuditLog).where(
                    AdminAuditLog.action == action, AdminAuditLog.created_at > now - timedelta(hours=1)
                )
            )
            if recent >= PER_HOUR:
                return
            db.execute(delete(AdminAuditLog).where(AdminAuditLog.action == action, AdminAuditLog.created_at < now - KEEP))
            db.add(AdminAuditLog(action=action, detail=detail, created_at=now))
            db.commit()
    except Exception as exc:  # Monitoring must never hide the original error.
        logger.error(json.dumps({"leo_error": "monitor", "detail": type(exc).__name__}))


def summary(db: Session) -> dict:
    now = datetime.now(UTC)
    sources = {action: source for source, action in ACTIONS.items()}
    scope = (AdminAuditLog.action.in_(sources), AdminAuditLog.created_at > now - timedelta(days=7))
    last = func.max(AdminAuditLog.created_at)
    rows = db.execute(
        select(AdminAuditLog.action, AdminAuditLog.detail, func.count(), last)
        .where(*scope)
        .group_by(AdminAuditLog.action, AdminAuditLog.detail)
        .order_by(last.desc())
        .limit(100)
    ).all()

    def count(*where) -> int:
        return db.scalar(select(func.count()).select_from(AdminAuditLog).where(*scope, *where)) or 0

    return {
        "last_day": count(AdminAuditLog.created_at > now - timedelta(days=1)),
        "last_week": count(),
        "items": [
            {"source": sources[action], "detail": detail or "", "count": total, "last_seen": seen}
            for action, detail, total, seen in rows
        ],
    }


def _where(exc: BaseException) -> str:
    """The deepest frame inside LEO's own code."""
    found = ""
    for frame in traceback.extract_tb(exc.__traceback__):
        path = Path(frame.filename)
        if path.is_relative_to(APP_DIR) and path.name != "monitoring.py":
            found = f"{path.relative_to(APP_DIR).as_posix()}:{frame.lineno}"
    return found


def _route(scope) -> str:
    path = getattr(scope.get("route"), "path", None) or "unknown"
    return f"{scope.get('method', '')} {path}"


class ErrorMiddleware:
    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        status = 0

        async def watch(message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
            await send(message)

        try:
            await self.app(scope, receive, watch)
        except Exception as exc:
            await run_in_threadpool(record, "server", f"{type(exc).__name__} {_route(scope)} {_where(exc)}".strip())
            raise
        code = scope.get("leo_error")
        # A plain 503 usually means a feature is switched off.
        if code or (status >= 500 and status != 503):
            await run_in_threadpool(record, "server", f"HTTP {status} {code or ''} {_route(scope)}".replace("  ", " "))


class ErrorLogHandler(logging.Handler):
    """Keeps errors the app handled itself, such as a failed Telegram update or email."""

    def emit(self, entry: logging.LogRecord) -> None:
        if entry.name == "leo":  # Database outages are logged there; the database cannot store them.
            return
        template = re.sub(r":?\s*%s", "", str(entry.msg))
        arg = entry.args[0] if isinstance(entry.args, tuple) and entry.args else None
        kind = arg if isinstance(arg, str) and re.fullmatch(r"[A-Za-z_]\w{0,60}", arg) else ""
        record("server", f"{entry.name}: {template} {kind}".strip())


def install() -> None:
    root = logging.getLogger("leo")
    if not any(isinstance(handler, ErrorLogHandler) for handler in root.handlers):
        root.addHandler(ErrorLogHandler(logging.ERROR))
        # Adding a handler would otherwise silence Python's default stderr output.
        root.addHandler(logging.StreamHandler())
        root.handlers[-1].setLevel(logging.WARNING)
