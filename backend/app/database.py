from __future__ import annotations

from pathlib import Path
from typing import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import get_settings


class Base(DeclarativeBase):
    pass


PROJECT_ROOT = Path(__file__).resolve().parents[2]


def resolve_database_url(database_url: str) -> str:
    sqlite_relative_prefix = "sqlite:///./"
    if database_url.startswith(sqlite_relative_prefix):
        relative_path = database_url.removeprefix(sqlite_relative_prefix)
        absolute_path = (PROJECT_ROOT / relative_path).resolve()
        return f"sqlite:///{absolute_path.as_posix()}"
    return database_url


settings = get_settings()
resolved_database_url = resolve_database_url(settings.database_url)
connect_args = {"check_same_thread": False} if resolved_database_url.startswith("sqlite") else {}
engine = create_engine(resolved_database_url, future=True, connect_args=connect_args)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False, class_=Session)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
