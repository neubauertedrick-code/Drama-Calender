from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..services.query_service import build_signals_response

router = APIRouter(tags=["signals"])


@router.get("/signals")
def get_signals(
    show_id: str | None = Query(default=None),
    source_type: str | None = Query(default=None),
    channel: str | None = Query(default=None),
    source_name: str | None = Query(default=None),
    match_status: str | None = Query(default="matched"),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> dict:
    return build_signals_response(
        db,
        show_id=show_id,
        source_type=source_type,
        channel=channel,
        source_name=source_name,
        match_status=match_status,
        limit=limit,
    )
