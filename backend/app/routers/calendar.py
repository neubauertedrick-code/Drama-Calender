from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..services.snapshot_service import build_calendar_response

router = APIRouter(tags=["calendar"])


@router.get("/calendar")
def get_calendar(
    month: str | None = Query(default=None),
    source_key: str = Query(default="all"),
    db: Session = Depends(get_db),
) -> dict:
    return build_calendar_response(db, month=month, source_key=source_key)
