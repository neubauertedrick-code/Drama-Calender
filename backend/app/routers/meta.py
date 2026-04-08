from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..services.snapshot_service import build_meta_response

router = APIRouter(tags=["meta"])


@router.get("/meta")
def get_meta(db: Session = Depends(get_db)) -> dict:
    return build_meta_response(db)
