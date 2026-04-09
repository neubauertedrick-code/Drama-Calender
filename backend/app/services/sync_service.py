from __future__ import annotations

import re
from datetime import datetime
from typing import Any

from sqlalchemy.orm import Session

from ingestion.pipeline import run_pipeline
from ..models import Change, Event, PriceSnapshot, Show, Source, SyncRun


def _parse_iso_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    return datetime.fromisoformat(value)


def _extract_price_range(value: str) -> tuple[int | None, int | None]:
    matches = [int(item) for item in re.findall(r"\d+", value or "")]
    if not matches:
        return None, None
    return min(matches), max(matches)


def run_sync(db: Session, *, today: str | None = None) -> SyncRun:
    sync_run = SyncRun(status="running", started_at=datetime.now().astimezone())
    db.add(sync_run)
    db.commit()
    db.refresh(sync_run)

    previous_success = (
        db.query(SyncRun)
        .filter(SyncRun.status == "success", SyncRun.payload_json.is_not(None))
        .order_by(SyncRun.completed_at.desc())
        .first()
    )
    previous_payload = previous_success.payload_json if previous_success else None

    try:
        payload = run_pipeline(previous_payload=previous_payload, today=today)
        _replace_snapshot_tables(db, payload)

        sync_run.status = "success"
        sync_run.completed_at = datetime.now().astimezone()
        sync_run.generated_at = _parse_iso_datetime(payload.get("generated_at"))
        sync_run.event_count = payload["stats"]["event_count"]
        sync_run.show_count = payload["stats"]["show_count"]
        sync_run.change_count = len(payload["changes"])
        sync_run.payload_json = payload
        sync_run.error_message = ""
        db.add(sync_run)
        db.commit()
        db.refresh(sync_run)
        return sync_run
    except Exception as exc:
        db.rollback()
        sync_run.status = "failed"
        sync_run.completed_at = datetime.now().astimezone()
        sync_run.error_message = str(exc)
        db.add(sync_run)
        db.commit()
        db.refresh(sync_run)
        raise


def _replace_snapshot_tables(db: Session, payload: dict[str, Any]) -> None:
    db.query(PriceSnapshot).delete()
    db.query(Event).delete()
    db.query(Change).delete()
    db.query(Show).delete()
    db.query(Source).delete()
    db.commit()

    for source in payload["sources"]:
        db.add(Source(key=source["key"], label=source["label"], raw_payload=source))

    for show in payload["shows"]:
        db.add(
            Show(
                id=show["id"],
                source_key=show["source_key"],
                title=show["title"],
                short_title=show["short_title"],
                genre=show["genre"],
                source=show["source"],
                poster_url=show.get("poster_url") or "",
                detail_url=show.get("detail_url") or "",
                booking_url=show.get("booking_url") or "",
                cast_text=show.get("cast_text") or "",
                next_event_at=_parse_iso_datetime(show.get("next_event_at")),
                next_event_date=datetime.fromisoformat(show["next_event_date"]).date() if show.get("next_event_date") else None,
                next_event_time=show.get("next_event_time"),
                next_event_label=show.get("next_event_label") or "",
                price_summary=show.get("price_summary") or "",
                status_summary=show.get("status_summary") or "",
                venue_summary=show.get("venue_summary") or "",
                event_count=show.get("event_count") or 0,
                has_new_event=bool(show.get("has_new_event")),
                is_new_show=bool(show.get("is_new_show")),
                latest_change_at=_parse_iso_datetime(show.get("latest_change_at")),
                latest_change_summary=show.get("latest_change_summary") or "",
                change_count=show.get("change_count") or 0,
                raw_payload=show,
            )
        )

    for event in payload["events"]:
        db.add(
            Event(
                id=event["id"],
                show_id=event["show_id"],
                source_key=event["source_key"],
                title=event["title"],
                genre=event["genre"],
                source=event["source"],
                venue=event.get("venue") or "",
                event_date=datetime.fromisoformat(event["date"]).date(),
                event_time=event.get("time"),
                starts_at=_parse_iso_datetime(event.get("starts_at")),
                time_label=event.get("time_label") or "",
                status=event.get("status") or "",
                price=event.get("price") or "",
                booking_url=event.get("booking_url") or "",
                detail_url=event.get("detail_url") or "",
                poster_url=event.get("poster_url") or "",
                description=event.get("description") or "",
                raw_time_desc=event.get("raw_time_desc") or "",
                source_reference=event.get("source_reference") or "",
                short_title=event.get("short_title") or "",
                cast_text=event.get("cast_text") or "",
                is_new=bool(event.get("is_new")),
                is_new_show=bool(event.get("is_new_show")),
                raw_payload=event,
            )
        )

        price_min, price_max = _extract_price_range(event.get("price") or "")
        db.add(
            PriceSnapshot(
                show_id=event["show_id"],
                event_id=event["id"],
                platform="official",
                price_summary=event.get("price") or "",
                price_min=price_min,
                price_max=price_max,
                status=event.get("status") or "",
                captured_at=_parse_iso_datetime(payload.get("generated_at")) or datetime.now().astimezone(),
                raw_payload=event,
            )
        )

    for change in payload["changes"]:
        db.add(
            Change(
                id=change["id"],
                show_id=change["show_id"],
                source_key=change["source_key"],
                show_title=change.get("show_title") or "",
                show_short_title=change.get("show_short_title") or "",
                show_source=change.get("show_source") or "",
                show_poster_url=change.get("show_poster_url") or "",
                change_type=change["type"],
                label=change.get("label") or "",
                summary=change.get("summary") or "",
                detected_at=_parse_iso_datetime(change["detected_at"]) or datetime.now().astimezone(),
                raw_payload=change,
            )
        )

    db.commit()
