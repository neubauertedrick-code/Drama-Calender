from __future__ import annotations

from collections import defaultdict
from datetime import date
from typing import Any

from sqlalchemy import desc, func, or_, select
from sqlalchemy.orm import Session

from ingestion.common import APP_DESCRIPTION, APP_TITLE, NOTES, SOURCE_OPTIONS, sort_key
from ingestion.connectors import get_connector_catalog, get_source_options
from ..models import Change, Event, PriceSnapshot, Show, Signal, Source, SyncRun, TicketingOffer


def empty_payload() -> dict[str, Any]:
    return {
        "app_title": APP_TITLE,
        "app_description": APP_DESCRIPTION,
        "generated_at": "",
        "generated_at_label": "",
        "sources": get_source_options(),
        "connectors": get_connector_catalog(),
        "connector_runs": [],
        "cities": sorted({item.get("city") or "" for item in get_connector_catalog() if item.get("city") not in {"", "全国"}}),
        "categories": [],
        "venues": [],
        "districts": [],
        "connector_kinds": [],
        "stats": {
            "event_count": 0,
            "show_count": 0,
            "new_event_count": 0,
            "new_show_count": 0,
            "recent_change_count": 0,
            "changed_show_count": 0,
            "by_source": {},
            "by_genre": {},
            "by_category": {},
        },
        "months": [],
        "notes": [],
        "shows": [],
        "events": [],
        "changes": [],
        "signals": [],
        "ticketing_offers": [],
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
    return list(payload.get("sources") or get_source_options() or SOURCE_OPTIONS)


def _distinct_non_empty(values: list[str]) -> list[str]:
    seen: set[str] = set()
    items: list[str] = []
    for value in values:
        cleaned = (value or "").strip()
        if not cleaned or cleaned in seen:
            continue
        seen.add(cleaned)
        items.append(cleaned)
    return items


def _get_distinct_event_values(db: Session, column: Any) -> list[str]:
    rows = db.execute(select(column).where(column.is_not(None)).distinct().order_by(column)).scalars().all()
    return _distinct_non_empty([str(row) for row in rows if row is not None])


def _get_connector_kinds(db: Session, payload: dict[str, Any]) -> list[str]:
    values = _get_distinct_event_values(db, Event.connector_kind)
    if values:
        return values
    return list(payload.get("connector_kinds") or [])


def _merge_distinct_values(*groups: list[str]) -> list[str]:
    seen: set[str] = set()
    merged: list[str] = []
    for group in groups:
        for value in group:
            cleaned = (value or "").strip()
            if not cleaned or cleaned in seen:
                continue
            seen.add(cleaned)
            merged.append(cleaned)
    return merged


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


def _normalize_text_filter_value(value: str | None) -> str:
    cleaned = " ".join((value or "").strip().split())
    return cleaned.replace(" ", "").lower()


def _normalize_text_column(column: Any) -> Any:
    normalized = func.lower(func.coalesce(column, ""))
    normalized = func.replace(normalized, " ", "")
    normalized = func.replace(normalized, "　", "")
    return normalized


def _apply_text_contains_filter(query: Any, columns: list[Any], value: str | None) -> Any:
    normalized_value = _normalize_text_filter_value(value)
    if not normalized_value:
        return query

    pattern = f"%{normalized_value}%"
    return query.where(or_(*[_normalize_text_column(column).like(pattern) for column in columns]))


def _apply_event_dimension_filters(
    query: Any,
    *,
    source_key: str = "all",
    city: str | None = None,
    category: str | None = None,
    venue_name: str | None = None,
    district: str | None = None,
) -> Any:
    if source_key != "all":
        query = query.where(Event.source_key == source_key)
    if city:
        query = query.where(Event.city == city)
    if category:
        query = query.where(Event.category == category)
    if venue_name:
        query = query.where(Event.venue_name == venue_name)
    if district:
        query = query.where(Event.district == district)
    return query


def _build_stats(db: Session, payload: dict[str, Any]) -> dict[str, Any]:
    payload_stats = _payload_stats(payload)
    by_source_rows = db.execute(select(Event.source, func.count()).group_by(Event.source)).all()
    by_genre_rows = db.execute(select(Event.genre, func.count()).group_by(Event.genre)).all()
    by_category_rows = db.execute(select(Event.category, func.count()).group_by(Event.category)).all()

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
        "by_category": {category: count for category, count in by_category_rows},
    }


def _build_filter_payload(db: Session, payload: dict[str, Any]) -> dict[str, list[str]]:
    cities = _merge_distinct_values(
        _get_distinct_event_values(db, Event.city),
        list(payload.get("cities") or []),
        [item.get("city") or "" for item in get_connector_catalog() if item.get("city") not in {"", "全国"}],
    )
    categories = _get_distinct_event_values(db, Event.category)
    venues = _get_distinct_event_values(db, Event.venue_name)
    districts = _get_distinct_event_values(db, Event.district)
    connector_kinds = _get_connector_kinds(db, payload)
    return {
        "cities": cities,
        "categories": categories or list(payload.get("categories") or []),
        "venues": venues or list(payload.get("venues") or []),
        "districts": districts or list(payload.get("districts") or []),
        "connector_kinds": connector_kinds,
    }


def build_price_snapshots_for_show(db: Session, show_id: str, *, limit: int = 50) -> list[dict[str, Any]]:
    rows = db.execute(
        select(PriceSnapshot)
        .where(PriceSnapshot.show_id == show_id)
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
                "platform_name": raw_payload.get("platform_name") or row.platform,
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


def _serialize_ticketing_offer(row: TicketingOffer) -> dict[str, Any]:
    payload = dict(row.raw_payload or {})
    return {
        "id": row.id,
        "show_id": row.show_id,
        "event_id": row.event_id,
        "source_key": row.source_key,
        "connector_key": row.connector_key,
        "connector_kind": row.connector_kind,
        "platform_key": row.platform_key,
        "platform_name": row.platform_name,
        "booking_url": row.booking_url,
        "seat_map_url": row.seat_map_url,
        "price_summary": row.price_summary,
        "price_min": row.price_min,
        "price_max": row.price_max,
        "status": row.status,
        "captured_at": row.captured_at.isoformat() if row.captured_at else "",
        "ticket_tiers": list(payload.get("ticket_tiers") or []),
        "date": payload.get("date") or "",
        "time": payload.get("time"),
        "time_label": payload.get("time_label") or "",
        "venue_name": payload.get("venue_name") or "",
        "district": payload.get("district") or "",
        "category": payload.get("category") or "",
        "title": payload.get("title") or "",
        "short_title": payload.get("short_title") or "",
    }


def build_ticketing_offers_for_show(db: Session, show_id: str, *, limit: int = 100) -> list[dict[str, Any]]:
    rows = db.execute(
        select(TicketingOffer)
        .where(TicketingOffer.show_id == show_id)
        .order_by(TicketingOffer.event_id.asc(), TicketingOffer.platform_name.asc())
        .limit(limit)
    ).scalars().all()
    return [_serialize_ticketing_offer(row) for row in rows]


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
    filters = _build_filter_payload(db, payload)

    return {
        "app_title": payload.get("app_title") or APP_TITLE,
        "app_description": payload.get("app_description") or APP_DESCRIPTION,
        "generated_at": generated_at,
        "generated_at_label": generated_at_label,
        "sources": _get_sources(db, payload),
        "connectors": list(payload.get("connectors") or get_connector_catalog()),
        "cities": filters["cities"],
        "categories": filters["categories"],
        "venues": filters["venues"],
        "districts": filters["districts"],
        "connector_kinds": filters["connector_kinds"],
        "stats": _build_stats(db, payload),
        "months": _get_months(db),
        "notes": list(payload.get("notes") or NOTES),
        "latest_sync": _build_latest_sync_payload(latest_sync),
    }


def _apply_browse_filters(
    query: Any,
    *,
    source_key: str = "all",
    city: str | None = None,
    category: str | None = None,
    venue_name: str | None = None,
    district: str | None = None,
    show_query: str | None = None,
    actor_query: str | None = None,
) -> Any:
    query = _apply_event_dimension_filters(
        query,
        source_key=source_key,
        city=city,
        category=category,
        venue_name=venue_name,
        district=district,
    )
    query = _apply_text_contains_filter(query, [Event.title, Event.short_title], show_query)
    query = _apply_text_contains_filter(query, [Event.cast_text], actor_query)
    return query


def build_calendar_response(
    db: Session,
    month: str | None = None,
    source_key: str = "all",
    city: str | None = None,
    category: str | None = None,
    venue_name: str | None = None,
    district: str | None = None,
    show_query: str | None = None,
    actor_query: str | None = None,
) -> dict[str, Any]:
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
                "selected_city": city or "",
                "selected_category": category or "",
                "selected_venue_name": venue_name or "",
                "selected_district": district or "",
                "day_summaries": [],
                "events_by_date": {},
            }
        month_start, month_end = month_bounds
        query = query.where(Event.event_date >= month_start, Event.event_date < month_end)
    query = _apply_browse_filters(
        query,
        source_key=source_key,
        city=city,
        category=category,
        venue_name=venue_name,
        district=district,
        show_query=show_query,
        actor_query=actor_query,
    )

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
        "selected_city": city or "",
        "selected_category": category or "",
        "selected_venue_name": venue_name or "",
        "selected_district": district or "",
        "day_summaries": day_summaries,
        "events_by_date": dict(sorted(by_date.items())),
    }


def build_shows_response(
    db: Session,
    source_key: str = "all",
    month: str | None = None,
    city: str | None = None,
    category: str | None = None,
    venue_name: str | None = None,
    district: str | None = None,
    show_query: str | None = None,
    actor_query: str | None = None,
) -> dict[str, Any]:
    payload = get_latest_payload(db)
    latest_success = get_latest_successful_sync(db)
    generated_at, generated_at_label = _format_generated_at(latest_success, payload)

    query = select(Show)
    if source_key != "all":
        query = query.where(Show.source_key == source_key)
    if city:
        query = query.where(Show.city == city)
    if category:
        query = query.where(Show.category == category)
    if venue_name:
        query = query.where(Show.venue_name == venue_name)
    if district:
        query = query.where(Show.district == district)
    query = _apply_text_contains_filter(query, [Show.title, Show.short_title], show_query)
    query = _apply_text_contains_filter(query, [Show.cast_text], actor_query)
    if month:
        month_bounds = _month_bounds(month)
        if not month_bounds:
            return {
                "generated_at": generated_at,
                "generated_at_label": generated_at_label,
                "shows": [],
            }
        month_start, month_end = month_bounds
        valid_show_query = select(Event.show_id).where(Event.event_date >= month_start, Event.event_date < month_end).distinct()
        valid_show_query = _apply_event_dimension_filters(
            valid_show_query,
            source_key=source_key,
            city=city,
            category=category,
            venue_name=venue_name,
            district=district,
        )
        valid_show_ids = db.execute(valid_show_query).scalars().all()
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
        "ticketing_offers": build_ticketing_offers_for_show(db, show_id),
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
