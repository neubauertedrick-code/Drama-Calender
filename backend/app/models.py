from __future__ import annotations

from datetime import UTC, date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def utcnow() -> datetime:
    return datetime.now(UTC)


class Source(Base):
    __tablename__ = "sources"

    key: Mapped[str] = mapped_column(String(50), primary_key=True)
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    connector_kind: Mapped[str] = mapped_column(String(40), default="")
    city: Mapped[str] = mapped_column(String(40), default="")
    raw_payload: Mapped[dict] = mapped_column(JSON, default=dict)


class Show(Base):
    __tablename__ = "shows"

    id: Mapped[str] = mapped_column(String(120), primary_key=True)
    source_key: Mapped[str] = mapped_column(ForeignKey("sources.key"), index=True)
    connector_key: Mapped[str] = mapped_column(String(80), index=True, default="")
    connector_kind: Mapped[str] = mapped_column(String(40), index=True, default="")
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    short_title: Mapped[str] = mapped_column(String(255), nullable=False)
    genre: Mapped[str] = mapped_column(String(80), nullable=False)
    category: Mapped[str] = mapped_column(String(80), index=True, default="")
    source: Mapped[str] = mapped_column(String(120), nullable=False)
    city: Mapped[str] = mapped_column(String(40), index=True, default="")
    district: Mapped[str] = mapped_column(String(80), index=True, default="")
    venue_name: Mapped[str] = mapped_column(String(255), index=True, default="")
    poster_url: Mapped[str] = mapped_column(Text, default="")
    detail_url: Mapped[str] = mapped_column(Text, default="")
    booking_url: Mapped[str] = mapped_column(Text, default="")
    cast_text: Mapped[str] = mapped_column(Text, default="")
    next_event_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    next_event_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    next_event_time: Mapped[str | None] = mapped_column(String(20), nullable=True)
    next_event_label: Mapped[str] = mapped_column(String(120), default="")
    price_summary: Mapped[str] = mapped_column(String(255), default="")
    status_summary: Mapped[str] = mapped_column(String(255), default="")
    venue_summary: Mapped[str] = mapped_column(String(255), default="")
    event_count: Mapped[int] = mapped_column(Integer, default=0)
    has_new_event: Mapped[bool] = mapped_column(Boolean, default=False)
    is_new_show: Mapped[bool] = mapped_column(Boolean, default=False)
    latest_change_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    latest_change_summary: Mapped[str] = mapped_column(Text, default="")
    change_count: Mapped[int] = mapped_column(Integer, default=0)
    raw_payload: Mapped[dict] = mapped_column(JSON, default=dict)

    events: Mapped[list["Event"]] = relationship(back_populates="show", cascade="all, delete-orphan")
    changes: Mapped[list["Change"]] = relationship(back_populates="show", cascade="all, delete-orphan")


class Event(Base):
    __tablename__ = "events"

    id: Mapped[str] = mapped_column(String(150), primary_key=True)
    show_id: Mapped[str] = mapped_column(ForeignKey("shows.id"), index=True)
    source_key: Mapped[str] = mapped_column(String(50), index=True)
    connector_key: Mapped[str] = mapped_column(String(80), index=True, default="")
    connector_kind: Mapped[str] = mapped_column(String(40), index=True, default="")
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    genre: Mapped[str] = mapped_column(String(80), nullable=False)
    category: Mapped[str] = mapped_column(String(80), index=True, default="")
    source: Mapped[str] = mapped_column(String(120), nullable=False)
    city: Mapped[str] = mapped_column(String(40), index=True, default="")
    district: Mapped[str] = mapped_column(String(80), index=True, default="")
    venue: Mapped[str] = mapped_column(String(255), default="")
    venue_name: Mapped[str] = mapped_column(String(255), index=True, default="")
    event_date: Mapped[date] = mapped_column(Date, index=True)
    event_time: Mapped[str | None] = mapped_column(String(20), nullable=True)
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    time_label: Mapped[str] = mapped_column(String(120), default="")
    status: Mapped[str] = mapped_column(String(255), default="")
    price: Mapped[str] = mapped_column(String(255), default="")
    booking_url: Mapped[str] = mapped_column(Text, default="")
    detail_url: Mapped[str] = mapped_column(Text, default="")
    poster_url: Mapped[str] = mapped_column(Text, default="")
    description: Mapped[str] = mapped_column(Text, default="")
    raw_time_desc: Mapped[str] = mapped_column(Text, default="")
    source_reference: Mapped[str] = mapped_column(Text, default="")
    short_title: Mapped[str] = mapped_column(String(255), default="")
    cast_text: Mapped[str] = mapped_column(Text, default="")
    is_new: Mapped[bool] = mapped_column(Boolean, default=False)
    is_new_show: Mapped[bool] = mapped_column(Boolean, default=False)
    raw_payload: Mapped[dict] = mapped_column(JSON, default=dict)

    show: Mapped["Show"] = relationship(back_populates="events")
    matched_draft_rows: Mapped[list["BufferDraftRow"]] = relationship(back_populates="matched_event")
    user_selections: Mapped[list["UserEventSelection"]] = relationship(back_populates="canonical_event")


class Change(Base):
    __tablename__ = "changes"

    id: Mapped[str] = mapped_column(String(150), primary_key=True)
    show_id: Mapped[str] = mapped_column(ForeignKey("shows.id"), index=True)
    source_key: Mapped[str] = mapped_column(String(50), index=True)
    show_title: Mapped[str] = mapped_column(String(255), default="")
    show_short_title: Mapped[str] = mapped_column(String(255), default="")
    show_source: Mapped[str] = mapped_column(String(120), default="")
    show_poster_url: Mapped[str] = mapped_column(Text, default="")
    change_type: Mapped[str] = mapped_column(String(80), index=True)
    label: Mapped[str] = mapped_column(String(120), default="")
    summary: Mapped[str] = mapped_column(Text, default="")
    detected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    raw_payload: Mapped[dict] = mapped_column(JSON, default=dict)

    show: Mapped["Show"] = relationship(back_populates="changes")


class PriceSnapshot(Base):
    __tablename__ = "price_snapshots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    show_id: Mapped[str] = mapped_column(String(120), index=True)
    event_id: Mapped[str] = mapped_column(String(150), index=True)
    platform: Mapped[str] = mapped_column(String(80), default="official")
    price_summary: Mapped[str] = mapped_column(String(255), default="")
    price_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    price_max: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String(255), default="")
    captured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    raw_payload: Mapped[dict] = mapped_column(JSON, default=dict)


class TicketingOffer(Base):
    __tablename__ = "ticketing_offers"

    id: Mapped[str] = mapped_column(String(160), primary_key=True)
    show_id: Mapped[str] = mapped_column(String(120), index=True)
    event_id: Mapped[str] = mapped_column(String(150), index=True)
    source_key: Mapped[str] = mapped_column(String(50), index=True, default="")
    connector_key: Mapped[str] = mapped_column(String(80), index=True, default="")
    connector_kind: Mapped[str] = mapped_column(String(40), index=True, default="")
    platform_key: Mapped[str] = mapped_column(String(80), index=True, default="")
    platform_name: Mapped[str] = mapped_column(String(120), index=True, default="")
    booking_url: Mapped[str] = mapped_column(Text, default="")
    seat_map_url: Mapped[str] = mapped_column(Text, default="")
    price_summary: Mapped[str] = mapped_column(String(255), default="")
    price_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    price_max: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String(255), default="")
    captured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    raw_payload: Mapped[dict] = mapped_column(JSON, default=dict)


class Signal(Base):
    __tablename__ = "signals"

    id: Mapped[str] = mapped_column(String(120), primary_key=True)
    show_id: Mapped[str | None] = mapped_column(String(120), index=True, nullable=True)
    source_type: Mapped[str] = mapped_column(String(80), index=True)
    source_name: Mapped[str] = mapped_column(String(120), index=True)
    channel: Mapped[str] = mapped_column(String(80), index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    summary: Mapped[str] = mapped_column(Text, default="")
    url: Mapped[str] = mapped_column(Text, default="")
    captured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    credibility_level: Mapped[str] = mapped_column(String(40), default="official")
    match_status: Mapped[str] = mapped_column(String(40), default="unmatched", index=True)
    raw_payload: Mapped[dict] = mapped_column(JSON, default=dict)


class SyncRun(Base):
    __tablename__ = "sync_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    status: Mapped[str] = mapped_column(String(40), index=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    generated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    event_count: Mapped[int] = mapped_column(Integer, default=0)
    show_count: Mapped[int] = mapped_column(Integer, default=0)
    change_count: Mapped[int] = mapped_column(Integer, default=0)
    error_message: Mapped[str] = mapped_column(Text, default="")
    payload_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    preferences_json: Mapped[dict] = mapped_column(JSON, default=dict)
    theme_id: Mapped[str] = mapped_column(String(80), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    buffer_drafts: Mapped[list["BufferDraft"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    event_selections: Mapped[list["UserEventSelection"]] = relationship(back_populates="user", cascade="all, delete-orphan")


class BufferDraft(Base):
    __tablename__ = "buffer_drafts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    raw_text: Mapped[str] = mapped_column(Text, default="")
    parse_status: Mapped[str] = mapped_column(String(40), default="empty", index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user: Mapped["User"] = relationship(back_populates="buffer_drafts")
    rows: Mapped[list["BufferDraftRow"]] = relationship(back_populates="draft", cascade="all, delete-orphan")


class BufferDraftRow(Base):
    __tablename__ = "buffer_draft_rows"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    draft_id: Mapped[int] = mapped_column(ForeignKey("buffer_drafts.id"), index=True)
    raw_line: Mapped[str] = mapped_column(Text, default="")
    normalized_title: Mapped[str] = mapped_column(String(255), default="")
    normalized_date: Mapped[str] = mapped_column(String(20), default="", index=True)
    normalized_time: Mapped[str] = mapped_column(String(20), default="")
    venue_name: Mapped[str] = mapped_column(String(255), default="")
    cast_text: Mapped[str] = mapped_column(Text, default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    matched_event_id: Mapped[str | None] = mapped_column(ForeignKey("events.id"), nullable=True, index=True)
    match_status: Mapped[str] = mapped_column(String(40), default="unmatched", index=True)
    match_score: Mapped[int] = mapped_column(Integer, default=0)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)

    draft: Mapped["BufferDraft"] = relationship(back_populates="rows")
    matched_event: Mapped["Event | None"] = relationship(back_populates="matched_draft_rows")
    user_selections: Mapped[list["UserEventSelection"]] = relationship(back_populates="source_draft_row")


class UserEventSelection(Base):
    __tablename__ = "user_event_selections"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    canonical_event_id: Mapped[str | None] = mapped_column(ForeignKey("events.id"), nullable=True, index=True)
    source_draft_row_id: Mapped[int | None] = mapped_column(ForeignKey("buffer_draft_rows.id"), nullable=True, index=True)
    status: Mapped[str] = mapped_column(String(20), default="watch", index=True)
    title_snapshot: Mapped[str] = mapped_column(String(255), default="")
    date_snapshot: Mapped[str] = mapped_column(String(20), default="", index=True)
    time_snapshot: Mapped[str | None] = mapped_column(String(20), nullable=True)
    venue_snapshot: Mapped[str] = mapped_column(String(255), default="")
    city_snapshot: Mapped[str] = mapped_column(String(80), default="")
    district_snapshot: Mapped[str] = mapped_column(String(80), default="")
    cast_snapshot: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user: Mapped["User"] = relationship(back_populates="event_selections")
    canonical_event: Mapped["Event | None"] = relationship(back_populates="user_selections")
    source_draft_row: Mapped["BufferDraftRow | None"] = relationship(back_populates="user_selections")
