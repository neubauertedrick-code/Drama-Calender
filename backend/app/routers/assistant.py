from __future__ import annotations

from fastapi import APIRouter, Body, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..services.assistant_service import build_assistant_response

router = APIRouter(tags=["assistant"])


@router.post("/assistant/query")
def post_assistant_query(payload: dict = Body(default=None), db: Session = Depends(get_db)) -> dict:
    body = payload or {}
    return build_assistant_response(
        db,
        query=str(body.get("query") or ""),
        preferences=body.get("preferences") if isinstance(body.get("preferences"), dict) else None,
    )
