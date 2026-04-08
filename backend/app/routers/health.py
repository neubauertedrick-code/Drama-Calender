from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..database import get_db
from ..services.snapshot_service import get_latest_sync

router = APIRouter(tags=["health"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)) -> dict:
    db.execute(text("SELECT 1"))
    latest = get_latest_sync(db)
    return {
        "status": "ok",
        "database": "ok",
        "latest_sync_status": latest.status if latest else "idle",
        "latest_sync_completed_at": latest.completed_at.isoformat() if latest and latest.completed_at else "",
    }
