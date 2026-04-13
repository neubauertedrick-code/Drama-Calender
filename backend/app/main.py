from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .database import Base, engine
from .routers import assistant, auth, buffer, calendar, changes, health, me, meta, shows, signals, sync

settings = get_settings()
Base.metadata.create_all(bind=engine)

app = FastAPI(title=settings.api_title)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.frontend_origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix="/api")
app.include_router(meta.router, prefix="/api")
app.include_router(auth.router, prefix="/api")
app.include_router(me.router, prefix="/api")
app.include_router(buffer.router, prefix="/api")
app.include_router(assistant.router, prefix="/api")
app.include_router(calendar.router, prefix="/api")
app.include_router(shows.router, prefix="/api")
app.include_router(changes.router, prefix="/api")
app.include_router(signals.router, prefix="/api")
app.include_router(sync.router, prefix="/api")


@app.get("/")
def root() -> dict[str, str]:
    return {"name": settings.api_title, "docs": "/docs", "health": "/api/health"}
