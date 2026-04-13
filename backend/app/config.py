from __future__ import annotations

from functools import lru_cache

from pydantic import computed_field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=("backend/.env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    api_title: str = "Drama-Calender API / Theatre Buffer, Calendar & Metadata"
    database_url: str = "sqlite:///./backend/dev.db"
    frontend_origins_raw: str = "http://localhost:5173,http://127.0.0.1:5173"
    sync_trigger_token: str = ""
    sync_interval_hours: int = 4
    auth_jwt_secret: str = "dev-only-change-me"
    auth_token_ttl_hours: int = 336

    @computed_field
    @property
    def frontend_origins(self) -> list[str]:
        return [item.strip() for item in self.frontend_origins_raw.split(",") if item.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
