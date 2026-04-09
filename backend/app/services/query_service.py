from __future__ import annotations

from collections import defaultdict
from datetime import date
from typing import Any

from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from ingestion.common import APP_DESCRIPTION, APP_TITLE, NOTES, SOURCE_OPTIONS, sort_key
from ..models import Change, Event, PriceSnapshot, Show, Signal, Source, SyncRun


def empty_payload() -> dict[str, Any]:
    return {
        "app_title": APP_TITLE,
        "app_description": APP_DESCRIPTION,
        "generated_at": "",
        "generated_at_label": "",
        "sources": [],
        "stats": {
            "event_count": 0,
            "show_count": 0,
            "new_event_count": 0,
            "new_show_count": 0,
            "recent_change_count": 0,
            "changed_show_count": 0,
            "by_source": {},
            "by_genre": {},
        },
        "months": [],
        "notes": [],
        "shows": [],
        "events": [],
        "changes": [],
        "signals": [],
    }


def get_latest_sync(db: Session) -> SyncRun | None:
    return db.scalar(select(SyncRun).order_by(desc(SyncRun.started_at)).limit(1))


def get_latest_successful_sync(db: Session) -> SyncRun | None:
    return db.scalar(select(SyncRun).where(SyncRun.status == "success").order_by(desc(SyncRun.completed_at)).limit(1))


def get_latest_payload(db: Session) -> dict[str, Any]:
    latest = get_latest_successful_sync(db)
    if not latest or not latest.payload_json:
        return empty_payload()
    return latest.payload_json


def _serialize_raw_payload(raw_payload: dict[str, Any] | None, *, fallback: dict[str, Any] | None = None) -> dict[str, Any]:
    payload = dict(raw_payload or {})
    if payload:
        return payload
    return dict(fallback or {})


def _format_generated_at(latest_success: SyncRun | None, payload: dict[str, Any]) -> tuple[str, str]:
    if latest_success and latest_success.generated_at:
        return latest_success.generated_at.isoformat(), latest_success.generated_at.strftime("%Y-%m-%d %H:%M")
    return payload.get("generated_at", ""), payload.get("generated_at_label", "")


def _build_latest_sync_payload(latest_sync: SyncRun | None) -> dict[str, str]:
    return {
        "status": latest_sync.status if latest_sync else "idle",
        "started_at": latest_sync.started_at.isoformat() if latest_sync and latest_sync.started_at else "",
        "completed_at": latest_sync.completed_at.isoformat() if latest_sync and latest_sync.completed_at else "",
        "error_message": latest_sync.error_message if latest_sync else "",
    }


def _source_order_key(source_key: str) -> tuple[int, str]:
    order_map = {item["key"]: index for index, item in enumerate(SOURCE_OPTIONS)}
    return order_map.get(source_key, len(order_map) + 1), source_key


def _get_sources(db: Session, payload: dict[str, Any]) -> list[dict[str, Any]]:
    rows = db.execute(select(Source)).scalars().all()
    if rows:
        ordered_rows = sorted(rows, key=lambda row: _source_order_key(row.key))
        return [
            _serialize_raw_payload(
                row.raw_payload,
                fallback={
                    "key": row.key,
                    "label": row.label,
                },
            )
            for row in ordered_rows
        ]
    return list(payload.get("sources") or SOURCE_OPTIONS)


def _get_months(db: Session) -> list[str]:
    values = db.execute(select(Event.event_date).where(Event.event_date.is_not(None)).distinct().order_by(Event.event_date)).scalars().all()
    months: list[str] = []
    seen: set[str] = set()
    for value in values:
        month = value.isoformat()[:7]
        if month not in seen:
            seen.add(month)
            months.append(month)
    return months


def _month_bounds(value: str) -> tuple[date, date] | None:
    try:
        year, month = value.split("-")
        start = date(int(year), int(month), 1)
    except (TypeError, ValueError):
        return None
    if start.month == 12:
        return start, date(start.year + 1, 1, 1)
    return start, date(start.year, start.month + 1, 1)


def _payload_stats(payload: dict[str, Any]) -> dict[str, Any]:
    return payload.get("stats", {}) if payload else {}


def _build_stats(db: Session, payload: dict[str, Any]) -> dict[str, Any]:
    payload_stats = _payload_stats(payload)
    by_source_rows = db.execute(select(Event.source, func.count()).group_by(Event.source)).all()
    by_genre_rows = db.execute(select(Event.genre, func.count()).group_by(Event.genre)).all()

    event_count = db.scalar(select(func.count()).select_from(Event)) or 0
    show_count = db.scalar(select(func.count()).select_from(Show)) or 0
    new_event_count = db.scalar(select(func.count()).select_from(Event).where(Event.is_new.is_(True))) or 0
    new_show_count = db.scalar(select(func.count()).select_from(Show).where(Show.is_new_show.is_(True))) or 0

    return {
        "event_count": event_count,
        "show_count": show_count,
        "new_event_count": new_event_count,
        "new_show_count": new_show_count,
        "recent_change_count": payload_stats.get("recent_change_count", 0),
        "changed_show_count": payload_stats.get("changed_show_count", 0),
        "by_source": {source: count for source, count in by_source_rows},
        "by_genre": {genre: count for genre, count in by_genre_rows},
    }


def build_price_snapshots_for_show(db: Session, show_id: str, *, limit: int = 50) -> list[dict[str, Any]]:
    rows = db.execute(
        select(PriceSnapshot)
        .where(PriceSnapshot.show_id == show_id, PriceSnapshot.platform == "official")
        .order_by(PriceSnapshot.captured_at.desc(), PriceSnapshot.event_id.asc())
        .limit(limit)
    ).scalars().all()

    snapshots: list[dict[str, Any]] = []
    for row in rows:
        raw_payload = dict(row.raw_payload or {})
        snapshots.append(
            {
                "id": row.id,
                "show_id": row.show_id,
                "event_id": row.event_id,
                "platform": row.platform,
                "price_summary": row.price_summary or raw_payload.get("price") or "",
                "price_min": row.price_min,
                "price_max": row.price_max,
                "status": row.status or raw_payload.get("status") or "",
                "captured_at": row.captured_at.isoformat() if row.captured_at else "",
                "date": raw_payload.get("date") or "",
                "time": raw_payload.get("time"),
                "time_label": raw_payload.get("time_label") or "",
                "venue": raw_payload.get("venue") or "",
                "title": raw_payload.get("title") or "",
                "short_title": raw_payload.get("short_title") or "",
            }
        )
    return snapshots


def _serialize_signal(row: Signal) -> dict[str, Any]:
    return {
        "id": row.id,
        "show_id": row.show_id,
        "source_type": row.source_type,
        "source_name": row.source_name,
        "channel": row.channel,
        "title": row.title,
        "summary": row.summary,
        "url": row.url,
        "captured_at": row.captured_at.isoformat() if row.captured_at else "",
        "published_at": row.published_at.isoformat() if row.published_at else None,
        "credibility_level": row.credibility_level,
        "match_status": row.match_status,
    }


def build_signals_for_show(db: Session, show_id: str, *, limit: int = 20) -> list[dict[str, Any]]:
    rows = db.execute(
        select(Signal)
        .where(Signal.show_id == show_id, Signal.match_status == "matched")
        .order_by(Signal.published_at.desc(), Signal.captured_at.desc(), Signal.title.asc())
        .limit(limit)
    ).scalars().all()
    return [_serialize_signal(row) for row in rows]


def build_meta_response(db: Session) -> dict[str, Any]:
    payload = get_latest_payload(db)
    latest_sync = get_latest_sync(db)
    latest_success = get_latest_successful_sync(db)
    generated_at, generated_at_label = _format_generated_at(latest_success, payload)

    return {
        "app_title": payload.get("app_title") or APP_TITLE,
        "app_description": payload.get("app_description") or APP_DESCRIPTION,
        "generated_at": generated_at,
        "generated_at_label": generated_at_label,
        "sources": _get_sources(db, payload),
        "stats": _build_stats(db, payload),
        "months": _get_months(db),
        "notes": list(payload.get("notes") or NOTES),
        "latest_sync": _build_latest_sync_payload(latest_sync),
    }


def build_calendar_response(db: Session, month: str | None = None, source_key: str = "all") -> dict[str, Any]:
    payload = get_latest_payload(db)
    latest_success = get_latest_successful_sync(db)
    generated_at, generated_at_label = _format_generated_at(latest_success, payload)
    sources = _get_sources(db, payload)
    months = _get_months(db)
    target_month = month or (months[0] if months else "")

    query = select(Event)
    if target_month:
        month_bounds = _month_bounds(target_month)
        if not month_bounds:
            return {
                "generated_at": generated_at,
                "generated_at_label": generated_at_label,
                "sources": sources,
                "months": months,
                "selected_month": target_month,
                "selected_source_key": source_key,
                "day_summaries": [],
                "events_by_date": {},
            }
        month_start, month_end = month_bounds
        query = query.where(Event.event_date >= month_start, Event.event_date < month_end)
    if source_key != "all":
        query = query.where(Event.source_key == source_key)

    rows = db.execute(query).scalars().all()
    events = [_serialize_raw_payload(row.raw_payload) for row in rows]
    events.sort(key=sort_key)

    by_date: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for event in events:
        by_date[event["date"]].append(event)

    day_summaries = [
        {
            "date": current_date,
            "event_count": len(items),
            "show_ids": sorted({item["show_id"] for item in items}),
            "source_keys": sorted({item["source_key"] for item in items}),
        }
        for current_date, items in sorted(by_date.items())
    ]

    return {
        "generated_at": generated_at,
        "generated_at_label": generated_at_label,
        "sources": sources,
        "months": months,
        "selected_month": target_month,
        "selected_source_key": source_key,
        "day_summaries": day_summaries,
        "events_by_date": dict(sorted(by_date.items())),
    }


def build_shows_response(db: Session, source_key: str = "all", month: str | None = None) -> dict[str, Any]:
    payload = get_latest_payload(db)
    latest_success = get_latest_successful_sync(db)
    generated_at, generated_at_label = _format_generated_at(latest_success, payload)

    query = select(Show)
    if source_key != "all":
        query = query.where(Show.source_key == source_key)
    if month:
        month_bounds = _month_bounds(month)
        if not month_bounds:
            return {
                "generated_at": generated_at,
                "generated_at_label": generated_at_label,
                "shows": [],
            }
        month_start, month_end = month_bounds
        valid_show_ids = db.execute(
            select(Event.show_id)
            .where(Event.event_date >= month_start, Event.event_date < month_end)
            .distinct()
        ).scalars().all()
        if not valid_show_ids:
            return {
                "generated_at": generated_at,
                "generated_at_label": generated_at_label,
                "shows": [],
            }
        query = query.where(Show.id.in_(valid_show_ids))

    rows = db.execute(query.order_by(Show.next_event_at.asc(), Show.short_title.asc())).scalars().all()
    shows = [_serialize_raw_payload(row.raw_payload) for row in rows]
    return {
        "generated_at": generated_at,
        "generated_at_label": generated_at_label,
        "shows": shows,
    }


def build_show_detail_response(db: Session, show_id: str) -> dict[str, Any] | None:
    payload = get_latest_payload(db)
    latest_success = get_latest_successful_sync(db)
    generated_at, generated_at_label = _format_generated_at(latest_success, payload)

    show = db.get(Show, show_id)
    if not show:
        return None

    event_rows = db.execute(
        select(Event)
        .where(Event.show_id == show_id)
        .order_by(Event.starts_at.asc(), Event.event_date.asc(), Event.event_time.asc(), Event.title.asc())
    ).scalars().all()
    change_rows = db.execute(
        select(Change)
        .where(Change.show_id == show_id)
        .order_by(Change.detected_at.desc(), Change.show_short_title.asc())
    ).scalars().all()

    return {
        "generated_at": generated_at,
        "generated_at_label": generated_at_label,
        "show": _serialize_raw_payload(show.raw_payload),
        "events": [_serialize_raw_payload(row.raw_payload) for row in event_rows],
        "changes": [_serialize_raw_payload(row.raw_payload) for row in change_rows],
        "price_snapshots": build_price_snapshots_for_show(db, show_id),
        "signals": build_signals_for_show(db, show_id),
    }


def build_changes_response(
    db: Session,
    *,
    source_key: str = "all",
    show_id: str | None = None,
    change_type: str | None = None,
    limit: int = 50,
) -> dict[str, Any]:
    payload = get_latest_payload(db)
    latest_success = get_latest_successful_sync(db)
    generated_at, generated_at_label = _format_generated_at(latest_success, payload)

    query = select(Change)
    if source_key != "all":
        query = query.where(Change.source_key == source_key)
    if show_id:
        query = query.where(Change.show_id == show_id)
    if change_type:
        query = query.where(Change.change_type == change_type)

    rows = db.execute(
        query.order_by(Change.detected_at.desc(), Change.show_short_title.asc()).limit(limit)
    ).scalars().all()
    changes = [_serialize_raw_payload(row.raw_payload) for row in rows]

    return {
        "generated_at": generated_at,
        "generated_at_label": generated_at_label,
        "changes": changes,
    }


def build_signals_response(
    db: Session,
    *,
    show_id: str | None = None,
    source_type: str | None = None,
    channel: str | None = None,
    source_name: str | None = None,
    match_status: str | None = "matched",
    limit: int = 50,
) -> dict[str, Any]:
    payload = get_latest_payload(db)
    latest_success = get_latest_successful_sync(db)
    generated_at, generated_at_label = _format_generated_at(latest_success, payload)

    query = select(Signal)
    if show_id:
        query = query.where(Signal.show_id == show_id)
    if source_type:
        query = query.where(Signal.source_type == source_type)
    if channel:
        query = query.where(Signal.channel == channel)
    if source_name:
        query = query.where(Signal.source_name == source_name)
    if match_status:
        query = query.where(Signal.match_status == match_status)

    rows = db.execute(
        query.order_by(Signal.published_at.desc(), Signal.captured_at.desc(), Signal.title.asc()).limit(limit)
    ).scalars().all()

    return {
        "generated_at": generated_at,
        "generated_at_label": generated_at_label,
        "signals": [_serialize_signal(row) for row in rows],
    }
