from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..services.query_service import build_calendar_response

router = APIRouter(tags=["calendar"])


@router.get("/calendar")
def get_calendar(
    month: str | None = Query(default=None),
    source_key: str = Query(default="all"),
    city: str | None = Query(default=None),
    category: str | None = Query(default=None),
    venue_name: str | None = Query(default=None),
    district: str | None = Query(default=None),
    show_query: str | None = Query(default=None),
    actor_query: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> dict:
    return build_calendar_response(
        db,
        month=month,
        source_key=source_key,
        city=city,
        category=category,
        venue_name=venue_name,
        district=district,
        show_query=show_query,
        actor_query=actor_query,
    )
