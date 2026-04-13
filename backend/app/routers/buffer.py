from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User
from ..security import get_current_user
from ..services.buffer_service import create_draft, get_owned_draft, import_draft, serialize_buffer_draft, update_draft

router = APIRouter(tags=["buffer"])


class BufferDraftCreatePayload(BaseModel):
    raw_text: str = Field(min_length=1)


class BufferDraftRowUpdatePayload(BaseModel):
    id: int
    normalized_title: str | None = None
    normalized_date: str | None = None
    normalized_time: str | None = None
    venue_name: str | None = None
    cast_text: str | None = None
    notes: str | None = None


class BufferDraftUpdatePayload(BaseModel):
    raw_text: str | None = None
    rows: list[BufferDraftRowUpdatePayload] | None = None


class BufferImportPayload(BaseModel):
    row_ids: list[int] | None = None
    status: str = "watch"


@router.post("/buffer/drafts")
def post_buffer_draft(
    payload: BufferDraftCreatePayload,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    return create_draft(db, user, payload.raw_text)


@router.get("/buffer/drafts/{draft_id}")
def get_buffer_draft(
    draft_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    return serialize_buffer_draft(get_owned_draft(db, draft_id, user.id))


@router.patch("/buffer/drafts/{draft_id}")
def patch_buffer_draft(
    draft_id: int,
    payload: BufferDraftUpdatePayload,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    row_updates = [row.model_dump(exclude_none=True) for row in payload.rows] if payload.rows else None
    return update_draft(db, user, draft_id, raw_text=payload.raw_text, row_updates=row_updates)


@router.post("/buffer/drafts/{draft_id}/import")
def import_buffer_draft(
    draft_id: int,
    payload: BufferImportPayload,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    return import_draft(db, user, draft_id, row_ids=payload.row_ids, status_value=payload.status)
