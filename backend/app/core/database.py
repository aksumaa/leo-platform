import os
from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import NullPool

from app.core.config import get_settings

settings = get_settings()

engine_kwargs: dict = {"pool_pre_ping": True, "connect_args": {"connect_timeout": 10}}
if os.getenv("VERCEL"):
    engine_kwargs["poolclass"] = NullPool
    # Avoid server-side prepared statements across pooled (PgBouncer) connections.
    engine_kwargs["connect_args"]["prepare_threshold"] = None

engine = create_engine(settings.database_url, **engine_kwargs)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
