from __future__ import annotations

from collections import defaultdict
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from ..models import SyncRun


def empty_payload() -> dict[str, Any]:
    return {
        "app_title": "Beijing Theatre Planner",
        "app_description": "聚合北京音乐剧和话剧的公开演出信息。",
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


def build_meta_response(db: Session) -> dict[str, Any]:
    payload = get_latest_payload(db)
    latest = get_latest_sync(db)
    return {
        "app_title": payload["app_title"],
        "app_description": payload["app_description"],
        "generated_at": payload["generated_at"],
        "generated_at_label": payload["generated_at_label"],
        "sources": payload["sources"],
        "stats": payload["stats"],
        "months": payload["months"],
        "notes": payload["notes"],
        "latest_sync": {
            "status": latest.status if latest else "idle",
            "started_at": latest.started_at.isoformat() if latest else "",
            "completed_at": latest.completed_at.isoformat() if latest and latest.completed_at else "",
            "error_message": latest.error_message if latest else "",
        },
    }


def build_calendar_response(db: Session, month: str | None = None, source_key: str = "all") -> dict[str, Any]:
    payload = get_latest_payload(db)
    target_month = month or (payload["months"][0] if payload["months"] else "")
    events = [event for event in payload["events"] if event["date"].startswith(target_month)] if target_month else payload["events"]
    if source_key != "all":
        events = [event for event in events if event.get("source_key") == source_key]

    by_date: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for event in events:
        by_date[event["date"]].append(event)

    day_summaries = [
        {
            "date": date,
            "event_count": len(items),
            "show_ids": sorted({item["show_id"] for item in items}),
            "source_keys": sorted({item["source_key"] for item in items}),
        }
        for date, items in sorted(by_date.items())
    ]

    return {
        "generated_at": payload["generated_at"],
        "generated_at_label": payload["generated_at_label"],
        "sources": payload["sources"],
        "months": payload["months"],
        "selected_month": target_month,
        "selected_source_key": source_key,
        "day_summaries": day_summaries,
        "events_by_date": dict(sorted(by_date.items())),
    }


def build_shows_response(db: Session, source_key: str = "all", month: str | None = None) -> dict[str, Any]:
    payload = get_latest_payload(db)
    shows = payload["shows"]
    if source_key != "all":
        shows = [show for show in shows if show.get("source_key") == source_key]
    if month:
        valid_show_ids = {event["show_id"] for event in payload["events"] if event["date"].startswith(month)}
        shows = [show for show in shows if show["id"] in valid_show_ids]

    return {
        "generated_at": payload["generated_at"],
        "generated_at_label": payload["generated_at_label"],
        "shows": shows,
    }


def build_show_detail_response(db: Session, show_id: str) -> dict[str, Any] | None:
    payload = get_latest_payload(db)
    show = next((item for item in payload["shows"] if item["id"] == show_id), None)
    if not show:
        return None
    events = [event for event in payload["events"] if event["show_id"] == show_id]
    changes = [change for change in payload["changes"] if change["show_id"] == show_id]
    return {
        "generated_at": payload["generated_at"],
        "generated_at_label": payload["generated_at_label"],
        "show": show,
        "events": events,
        "changes": changes,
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
    changes = payload["changes"]
    if source_key != "all":
        changes = [change for change in changes if change.get("source_key") == source_key]
    if show_id:
        changes = [change for change in changes if change.get("show_id") == show_id]
    if change_type:
        changes = [change for change in changes if change.get("type") == change_type]
    return {
        "generated_at": payload["generated_at"],
        "generated_at_label": payload["generated_at_label"],
        "changes": changes[:limit],
    }
