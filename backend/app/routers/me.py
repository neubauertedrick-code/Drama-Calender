from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User
from ..security import get_current_user
from ..services.buffer_service import list_user_event_selections, update_event_selection_status, update_user_settings

router = APIRouter(tags=["me"])


class UserPreferencesPayload(BaseModel):
    home_district: str = ""
    preferred_districts: list[str] = []
    followed_people: list[str] = []
    preferred_categories: list[str] = []


class MeSettingsPayload(BaseModel):
    preferences: UserPreferencesPayload | None = None
    theme_id: str | None = None


class SelectionStatusPayload(BaseModel):
    status: str


@router.patch("/me/settings")
def patch_me_settings(
    payload: MeSettingsPayload,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    preferences = payload.preferences.model_dump() if payload.preferences else None
    return {"user": update_user_settings(db, user, preferences=preferences, theme_id=payload.theme_id)}


@router.get("/me/event-selections")
def get_my_event_selections(
    month: str | None = Query(default=None),
    status_value: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    return {"selections": list_user_event_selections(db, user, month=month, status_value=status_value)}


@router.patch("/me/event-selections/{selection_id}")
def patch_event_selection_status(
    selection_id: int,
    payload: SelectionStatusPayload,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    return update_event_selection_status(db, user, selection_id, status_value=payload.status)
