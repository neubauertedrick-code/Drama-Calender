from __future__ import annotations

import re
from datetime import datetime
from typing import Any

from sqlalchemy.orm import Session

from ingestion.pipeline import run_pipeline
from ..models import Change, Event, PriceSnapshot, Show, Signal, Source, SyncRun


def _parse_iso_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    return datetime.fromisoformat(value)


def _extract_price_range(value: str) -> tuple[int | None, int | None]:
    matches = [int(item) for item in re.findall(r"\d+", value or "")]
    if not matches:
        return None, None
    return min(matches), max(matches)


def _build_previous_ticketing_state_by_event(db: Session) -> dict[str, dict[str, Any]]:
    rows = (
        db.query(PriceSnapshot)
        .filter(PriceSnapshot.platform == "official")
        .order_by(PriceSnapshot.event_id.asc(), PriceSnapshot.captured_at.desc(), PriceSnapshot.id.desc())
        .all()
    )
    previous_state_by_event: dict[str, dict[str, Any]] = {}
    for row in rows:
        if row.event_id in previous_state_by_event:
            continue
        previous_state_by_event[row.event_id] = {
            "event_id": row.event_id,
            "price_summary": row.price_summary or "",
            "status": row.status or "",
            "captured_at": row.captured_at.isoformat() if row.captured_at else "",
            "raw_payload": dict(row.raw_payload or {}),
        }
    return previous_state_by_event


def _build_existing_signal_ids(db: Session) -> set[str]:
    return {row[0] for row in db.query(Signal.id).all() if row and row[0]}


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
    previous_ticketing_state_by_event = _build_previous_ticketing_state_by_event(db)
    previous_signal_ids = _build_existing_signal_ids(db)

    try:
        payload = run_pipeline(
            previous_payload=previous_payload,
            previous_ticketing_state_by_event=previous_ticketing_state_by_event,
            previous_signal_ids=previous_signal_ids,
            today=today,
        )
        snapshot_captured_at = datetime.now().astimezone().replace(microsecond=0)
        _replace_snapshot_tables(db, payload, snapshot_captured_at=snapshot_captured_at)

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


def _replace_snapshot_tables(db: Session, payload: dict[str, Any], *, snapshot_captured_at: datetime) -> None:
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
                captured_at=snapshot_captured_at,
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

    for signal in payload.get("signals", []):
        existing = db.get(Signal, signal["id"])
        if existing:
            existing.show_id = signal.get("show_id")
            existing.source_type = signal.get("source_type") or ""
            existing.source_name = signal.get("source_name") or ""
            existing.channel = signal.get("channel") or ""
            existing.title = signal.get("title") or ""
            existing.summary = signal.get("summary") or ""
            existing.url = signal.get("url") or ""
            existing.captured_at = snapshot_captured_at
            existing.published_at = _parse_iso_datetime(signal.get("published_at"))
            existing.credibility_level = signal.get("credibility_level") or "official"
            existing.match_status = signal.get("match_status") or "unmatched"
            existing.raw_payload = signal
            db.add(existing)
        else:
            db.add(
                Signal(
                    id=signal["id"],
                    show_id=signal.get("show_id"),
                    source_type=signal.get("source_type") or "",
                    source_name=signal.get("source_name") or "",
                    channel=signal.get("channel") or "",
                    title=signal.get("title") or "",
                    summary=signal.get("summary") or "",
                    url=signal.get("url") or "",
                    captured_at=snapshot_captured_at,
                    published_at=_parse_iso_datetime(signal.get("published_at")),
                    credibility_level=signal.get("credibility_level") or "official",
                    match_status=signal.get("match_status") or "unmatched",
                    raw_payload=signal,
                )
            )

    db.commit()
