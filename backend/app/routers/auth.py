from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User
from ..security import (
    create_access_token,
    get_current_user,
    hash_password,
    validate_email,
    validate_password,
    verify_password,
)
from ..services.buffer_service import normalize_preferences, serialize_user

router = APIRouter(tags=["auth"])


class AuthPayload(BaseModel):
    email: str
    password: str = Field(min_length=8, max_length=128)


def build_session_response(user: User) -> dict[str, object]:
    return {
        "access_token": create_access_token(user),
        "token_type": "bearer",
        "user": serialize_user(user),
    }


@router.post("/auth/register", status_code=status.HTTP_201_CREATED)
def register(payload: AuthPayload, db: Session = Depends(get_db)) -> dict[str, object]:
    email = validate_email(payload.email)
    password = validate_password(payload.password)
    existing = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    user = User(
        email=email,
        password_hash=hash_password(password),
        preferences_json=normalize_preferences(None),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return build_session_response(user)


@router.post("/auth/login")
def login(payload: AuthPayload, db: Session = Depends(get_db)) -> dict[str, object]:
    email = validate_email(payload.email)
    password = validate_password(payload.password)
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if not user or not verify_password(password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    return build_session_response(user)


@router.get("/auth/me")
def get_auth_me(user: User = Depends(get_current_user)) -> dict[str, object]:
    return serialize_user(user)
