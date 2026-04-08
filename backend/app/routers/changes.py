from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..services.snapshot_service import build_changes_response

router = APIRouter(tags=["changes"])


@router.get("/changes")
def get_changes(
    source_key: str = Query(default="all"),
    show_id: str | None = Query(default=None),
    change_type: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> dict:
    return build_changes_response(
        db,
        source_key=source_key,
        show_id=show_id,
        change_type=change_type,
        limit=limit,
    )
