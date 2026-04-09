from __future__ import annotations

import hashlib
import json
from collections import defaultdict
from datetime import datetime
from typing import Any

from .common import (
    APP_DESCRIPTION,
    APP_TITLE,
    CHANGE_HISTORY_LIMIT,
    NOTES,
    SOURCE_OPTIONS,
    TZ,
    clean_spaces,
    dedupe_preserve_order,
    event_schedule_signature,
    event_slot_key,
    extract_cast_text,
    extract_short_title,
    normalize_compare_text,
    previous_event_ids,
    pretty_event_slot,
    sort_key,
    summarize_prices,
    summarize_slot_labels,
    summarize_status,
    to_event_iso,
)
from .sources import fetch_bjry_events, fetch_ncpa_events


def enrich_events(events: list[dict[str, Any]]) -> None:
    for event in events:
        event["title"] = clean_spaces(event["title"])
        event["short_title"] = extract_short_title(event["title"])
        event["description"] = clean_spaces(event.get("description") or "")
        event["cast_text"] = extract_cast_text(event["title"], event["description"])
        event["starts_at"] = to_event_iso(event["date"], event.get("time"))


def mark_new_items(events: list[dict[str, Any]], known_ids: set[str]) -> None:
    seen_shows = {"-".join(event_id.split("-")[:2]) for event_id in known_ids}
    for event in events:
        event["is_new"] = event["id"] not in known_ids
        event["is_new_show"] = event["show_id"] not in seen_shows


def make_change_entry(
    *,
    show_id: str,
    show_title: str,
    show_short_title: str,
    show_source: str,
    show_poster_url: str,
    change_type: str,
    label: str,
    summary: str,
    detected_at: datetime,
) -> dict[str, Any]:
    digest_source = f"{show_id}|{change_type}|{summary}|{detected_at.isoformat()}"
    digest = hashlib.sha1(digest_source.encode("utf-8")).hexdigest()[:10]
    return {
        "id": f"{show_id}-{change_type}-{detected_at.strftime('%Y%m%d%H%M')}-{digest}",
        "show_id": show_id,
        "show_title": show_title,
        "show_short_title": show_short_title,
        "show_source": show_source,
        "show_poster_url": show_poster_url,
        "type": change_type,
        "label": label,
        "summary": summary,
        "detected_at": detected_at.isoformat(),
        "detected_at_label": detected_at.strftime("%Y-%m-%d %H:%M"),
    }


def _group_events_by_show(events: list[dict[str, Any]]) -> dict[str, list[dict[str, Any]]]:
    grouped: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for event in events:
        show_id = event.get("show_id")
        if show_id:
            grouped[show_id].append(event)
    for show_events in grouped.values():
        show_events.sort(key=sort_key)
    return grouped


def build_schedule_changes(
    events: list[dict[str, Any]],
    previous_payload: dict[str, Any] | None,
    generated_at: datetime,
) -> list[dict[str, Any]]:
    previous_events = previous_payload.get("events", []) if previous_payload else []
    previous_by_show = _group_events_by_show(previous_events)
    current_by_show = _group_events_by_show(events)
    current_changes: list[dict[str, Any]] = []

    for show_id, current_show_events in current_by_show.items():
        previous_show_events = previous_by_show.get(show_id, [])
        anchor = current_show_events[0]

        if not previous_show_events:
            summary = f"新增剧目，已发现 {len(current_show_events)} 场：{summarize_slot_labels(current_show_events)}"
            current_changes.append(
                make_change_entry(
                    show_id=show_id,
                    show_title=anchor["title"],
                    show_short_title=anchor["short_title"],
                    show_source=anchor["source"],
                    show_poster_url=anchor["poster_url"],
                    change_type="schedule",
                    label="排期变化",
                    summary=summary,
                    detected_at=generated_at,
                )
            )
            continue

        schedule_parts: list[str] = []
        previous_slots = {event_slot_key(event): event for event in previous_show_events}
        current_slots = {event_slot_key(event): event for event in current_show_events}
        previous_signatures = event_schedule_signature(previous_show_events)
        current_signatures = event_schedule_signature(current_show_events)

        added_events = [current_slots[key] for key in sorted(current_slots.keys() - previous_slots.keys())]
        removed_events = [previous_slots[key] for key in sorted(previous_slots.keys() - current_slots.keys())]
        changed_days = sorted(
            day
            for day in set(previous_signatures) & set(current_signatures)
            if previous_signatures[day] != current_signatures[day]
        )

        if added_events:
            schedule_parts.append(f"新增 {len(added_events)} 场：{summarize_slot_labels(added_events)}")
        if removed_events:
            schedule_parts.append(f"减少 {len(removed_events)} 场：{summarize_slot_labels(removed_events)}")
        if changed_days:
            readable_days = "、".join(f"{int(day[5:7])}月{int(day[8:10])}日" for day in changed_days[:3])
            if len(changed_days) > 3:
                readable_days += f" 等{len(changed_days)}天"
            schedule_parts.append(f"{readable_days} 的时间或场地安排有调整")

        if schedule_parts:
            current_changes.append(
                make_change_entry(
                    show_id=show_id,
                    show_title=anchor["title"],
                    show_short_title=anchor["short_title"],
                    show_source=anchor["source"],
                    show_poster_url=anchor["poster_url"],
                    change_type="schedule",
                    label="排期变化",
                    summary="；".join(schedule_parts),
                    detected_at=generated_at,
                )
            )

    current_changes.sort(key=lambda item: (item["detected_at"], item["show_short_title"]), reverse=True)
    return current_changes


def build_ticketing_changes(
    events: list[dict[str, Any]],
    previous_ticketing_state_by_event: dict[str, dict[str, Any]] | None,
    generated_at: datetime,
) -> list[dict[str, Any]]:
    current_by_show = _group_events_by_show(events)
    previous_ticketing_state_by_event = previous_ticketing_state_by_event or {}
    current_changes: list[dict[str, Any]] = []

    for show_id, current_show_events in current_by_show.items():
        anchor = current_show_events[0]
        price_updates: list[str] = []
        status_updates: list[str] = []

        for current_event in current_show_events:
            previous_state = previous_ticketing_state_by_event.get(current_event["id"])
            if not previous_state:
                continue

            if normalize_compare_text(previous_state.get("price_summary")) != normalize_compare_text(current_event.get("price")):
                price_updates.append(pretty_event_slot(current_event))

            if normalize_compare_text(previous_state.get("status")) != normalize_compare_text(current_event.get("status")):
                previous_status = clean_spaces(previous_state.get("status") or "待定")
                current_status = clean_spaces(current_event.get("status") or "待定")
                status_updates.append(f"{pretty_event_slot(current_event)} {previous_status} -> {current_status}")

        ticket_parts: list[str] = []
        if price_updates:
            preview = "、".join(price_updates[:3])
            if len(price_updates) > 3:
                preview += f" 等{len(price_updates)}场"
            ticket_parts.append(f"票价更新：{preview}")
        if status_updates:
            preview = "；".join(status_updates[:2])
            if len(status_updates) > 2:
                preview += f"；等{len(status_updates)}场"
            ticket_parts.append(f"票务状态变化：{preview}")

        if ticket_parts:
            current_changes.append(
                make_change_entry(
                    show_id=show_id,
                    show_title=anchor["title"],
                    show_short_title=anchor["short_title"],
                    show_source=anchor["source"],
                    show_poster_url=anchor["poster_url"],
                    change_type="ticketing",
                    label="票务变化",
                    summary="；".join(ticket_parts),
                    detected_at=generated_at,
                )
            )

    current_changes.sort(key=lambda item: (item["detected_at"], item["show_short_title"]), reverse=True)
    return current_changes


def merge_change_history(
    previous_payload: dict[str, Any] | None,
    current_changes: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    previous_changes = previous_payload.get("changes", []) if previous_payload else []
    merged = current_changes + previous_changes
    deduped: dict[str, dict[str, Any]] = {}
    for change in merged:
        change_id = change.get("id")
        if not change_id:
            raw = json.dumps(change, ensure_ascii=False, sort_keys=True)
            digest = hashlib.sha1(raw.encode("utf-8")).hexdigest()[:12]
            change_id = f"legacy-{digest}"
            change["id"] = change_id
        if change_id not in deduped:
            deduped[change_id] = change
    items = list(deduped.values())
    items.sort(key=lambda item: (item.get("detected_at") or "", item.get("show_short_title") or ""), reverse=True)
    return items[:CHANGE_HISTORY_LIMIT]


def build_shows(events: list[dict[str, Any]], changes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    events_by_show: dict[str, list[dict[str, Any]]] = defaultdict(list)
    changes_by_show: dict[str, list[dict[str, Any]]] = defaultdict(list)

    for event in events:
        events_by_show[event["show_id"]].append(event)
    for change in changes:
        changes_by_show[change["show_id"]].append(change)

    shows: list[dict[str, Any]] = []
    for show_id, show_events in events_by_show.items():
        show_events.sort(key=sort_key)
        first_event = show_events[0]
        cast_candidates = dedupe_preserve_order([event.get("cast_text") or "" for event in show_events])
        venues = dedupe_preserve_order([event.get("venue") or "" for event in show_events])
        show_changes = sorted(changes_by_show.get(show_id, []), key=lambda item: item["detected_at"], reverse=True)

        shows.append(
            {
                "id": show_id,
                "title": first_event["title"],
                "short_title": first_event["short_title"],
                "genre": first_event["genre"],
                "source": first_event["source"],
                "source_key": first_event["source_key"],
                "poster_url": first_event["poster_url"],
                "detail_url": first_event["detail_url"],
                "booking_url": first_event["booking_url"],
                "source_reference": first_event["source_reference"],
                "cast_text": cast_candidates[0] if cast_candidates else "",
                "next_event_at": first_event["starts_at"],
                "next_event_date": first_event["date"],
                "next_event_time": first_event.get("time"),
                "next_event_label": pretty_event_slot(first_event),
                "price_summary": summarize_prices([event.get("price") or "" for event in show_events]),
                "status_summary": summarize_status(show_events),
                "venue_summary": " / ".join(venues[:2]) + (f" 等{len(venues)}个场馆" if len(venues) > 2 else ""),
                "event_count": len(show_events),
                "has_new_event": any(event.get("is_new") for event in show_events),
                "is_new_show": any(event.get("is_new_show") for event in show_events),
                "latest_change_at": show_changes[0]["detected_at"] if show_changes else "",
                "latest_change_summary": show_changes[0]["summary"] if show_changes else "",
                "change_count": len(show_changes),
                "recent_change_summaries": [change["summary"] for change in show_changes[:2]],
            }
        )

    shows.sort(key=lambda show: (show["next_event_at"], show["short_title"]))
    return shows


def build_payload(
    *,
    events: list[dict[str, Any]],
    shows: list[dict[str, Any]],
    changes: list[dict[str, Any]],
    current_changes: list[dict[str, Any]],
    generated_at: datetime,
) -> dict[str, Any]:
    months = sorted({event["date"][:7] for event in events})
    by_source: dict[str, int] = defaultdict(int)
    by_genre: dict[str, int] = defaultdict(int)
    for event in events:
        by_source[event["source"]] += 1
        by_genre[event["genre"]] += 1

    return {
        "app_title": APP_TITLE,
        "app_description": APP_DESCRIPTION,
        "generated_at": generated_at.isoformat(),
        "generated_at_label": generated_at.strftime("%Y-%m-%d %H:%M"),
        "sources": SOURCE_OPTIONS,
        "stats": {
            "event_count": len(events),
            "show_count": len(shows),
            "new_event_count": sum(1 for event in events if event["is_new"]),
            "new_show_count": sum(1 for show in shows if show["is_new_show"]),
            "recent_change_count": len(current_changes),
            "changed_show_count": len({change["show_id"] for change in current_changes}),
            "by_source": dict(by_source),
            "by_genre": dict(by_genre),
        },
        "months": months,
        "notes": NOTES,
        "shows": shows,
        "events": events,
        "changes": changes,
    }


def run_pipeline(
    *,
    previous_payload: dict[str, Any] | None = None,
    previous_ticketing_state_by_event: dict[str, dict[str, Any]] | None = None,
    today: str | None = None,
) -> dict[str, Any]:
    today_value = datetime.now(TZ).date()
    if today:
        today_value = datetime.strptime(today, "%Y-%m-%d").date()

    fetched_events = fetch_ncpa_events(today_value) + fetch_bjry_events(today_value)
    events = [dict(event) for event in fetched_events]
    events.sort(key=sort_key)
    enrich_events(events)
    mark_new_items(events, previous_event_ids(previous_payload))

    generated_at = datetime.now(TZ).replace(second=0, microsecond=0)
    schedule_changes = build_schedule_changes(events, previous_payload, generated_at)
    ticketing_changes = build_ticketing_changes(events, previous_ticketing_state_by_event, generated_at)
    current_changes = sorted(
        schedule_changes + ticketing_changes,
        key=lambda item: (item["detected_at"], item["show_short_title"]),
        reverse=True,
    )
    changes = merge_change_history(previous_payload, current_changes)
    shows = build_shows(events, changes)
    payload = build_payload(
        events=events,
        shows=shows,
        changes=changes,
        current_changes=current_changes,
        generated_at=generated_at,
    )
    show_source_keys = {show["id"]: show.get("source_key", "") for show in payload["shows"]}
    for change in payload["changes"]:
        change.setdefault("source_key", show_source_keys.get(change["show_id"], ""))
    return payload
