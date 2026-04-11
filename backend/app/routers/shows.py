from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..services.query_service import build_show_detail_response, build_shows_response

router = APIRouter(tags=["shows"])


@router.get("/shows")
def get_shows(
    source_key: str = Query(default="all"),
    month: str | None = Query(default=None),
    city: str | None = Query(default=None),
    category: str | None = Query(default=None),
    venue_name: str | None = Query(default=None),
    district: str | None = Query(default=None),
    show_query: str | None = Query(default=None),
    actor_query: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> dict:
    return build_shows_response(
        db,
        source_key=source_key,
        month=month,
        city=city,
        category=category,
        venue_name=venue_name,
        district=district,
        show_query=show_query,
        actor_query=actor_query,
    )


@router.get("/shows/{show_id}")
def get_show_detail(show_id: str, db: Session = Depends(get_db)) -> dict:
    detail = build_show_detail_response(db, show_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Show not found")
    return detail
