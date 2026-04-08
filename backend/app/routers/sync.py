from __future__ import annotations

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import get_db
from ..services.sync_service import run_sync

router = APIRouter(tags=["sync"])


@router.post("/sync/run", status_code=status.HTTP_202_ACCEPTED)
def trigger_sync(
    today: str | None = Query(default=None),
    x_sync_token: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> dict:
    settings = get_settings()
    if settings.sync_trigger_token and x_sync_token != settings.sync_trigger_token:
        raise HTTPException(status_code=401, detail="Invalid sync token")

    sync_run = run_sync(db, today=today)
    return {
        "status": sync_run.status,
        "generated_at": sync_run.generated_at.isoformat() if sync_run.generated_at else "",
        "event_count": sync_run.event_count,
        "show_count": sync_run.show_count,
        "change_count": sync_run.change_count,
    }
