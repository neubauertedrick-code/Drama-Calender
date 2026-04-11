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
    CONNECTOR_KIND_VENUE,
    NOTES,
    SIGNAL_MATCH_STATUS_MATCHED,
    SIGNAL_MATCH_STATUS_UNMATCHED,
    SOURCE_TYPE_OFFICIAL_CLOSED,
    SOURCE_TYPE_TICKETING_PLATFORM,
    TZ,
    build_default_ticket_offer,
    clean_spaces,
    dedupe_preserve_order,
    event_schedule_signature,
    event_slot_key,
    extract_cast_text,
    extract_short_title,
    infer_district_for_city,
    make_stable_id,
    normalize_category,
    normalize_compare_text,
    normalize_match_text,
    previous_event_ids,
    pretty_event_slot,
    signal_sort_key,
    sort_key,
    summarize_prices,
    summarize_slot_labels,
    summarize_status,
    summarize_ticket_offer_status,
    to_event_iso,
)
from .connectors import get_connector_catalog, get_event_connectors, get_signal_connectors, get_source_options


def _event_anchor_key(event: dict[str, Any]) -> tuple[int, int, int, int, int]:
    connector_kind = event.get("connector_kind") or ""
    source_key = event.get("source_key") or ""
    return (
        0 if connector_kind == CONNECTOR_KIND_VENUE else 1,
        0 if source_key in {"ncpa", "bjry"} else 1,
        0 if event.get("detail_url") else 1,
        -len(event.get("description") or ""),
        -len(event.get("title") or ""),
    )


def _normalize_ticket_offer(offer: dict[str, Any], event: dict[str, Any]) -> dict[str, Any]:
    normalized = dict(offer or {})
    default_offer = build_default_ticket_offer(event)
    normalized.setdefault("event_id", event["canonical_event_id"])
    normalized.setdefault("show_id", event["canonical_show_id"])
    normalized.setdefault("source_key", event.get("source_key") or "")
    normalized.setdefault("connector_key", event.get("connector_key") or "")
    normalized.setdefault("connector_kind", event.get("connector_kind") or CONNECTOR_KIND_VENUE)
    normalized["platform_key"] = clean_spaces(normalized.get("platform_key") or default_offer["platform_key"])
    normalized["platform_name"] = clean_spaces(normalized.get("platform_name") or default_offer["platform_name"])
    normalized["price_summary"] = clean_spaces(normalized.get("price_summary") or default_offer["price_summary"])
    normalized["status"] = clean_spaces(normalized.get("status") or default_offer["status"])
    normalized["booking_url"] = clean_spaces(normalized.get("booking_url") or default_offer["booking_url"])
    normalized["seat_map_url"] = clean_spaces(normalized.get("seat_map_url") or default_offer["seat_map_url"])
    normalized["ticket_tiers"] = list(normalized.get("ticket_tiers") or default_offer.get("ticket_tiers") or [])
    normalized.setdefault("price_min", default_offer.get("price_min"))
    normalized.setdefault("price_max", default_offer.get("price_max"))
    normalized["captured_at"] = normalized.get("captured_at") or None
    normalized["raw_payload"] = dict(normalized.get("raw_payload") or {})
    normalized["id"] = normalized.get("id") or make_stable_id(
        "ticket",
        event["canonical_event_id"],
        normalized["platform_key"],
        normalized["booking_url"] or normalized["price_summary"],
    )
    return normalized


def _build_canonical_ids(event: dict[str, Any]) -> None:
    title_key = normalize_match_text(event.get("short_title") or event.get("title") or "")
    venue_key = normalize_match_text(event.get("venue_name") or event.get("venue") or event.get("source") or "")
    city = clean_spaces(event.get("city") or event.get("connector_city") or "")
    event["canonical_show_id"] = make_stable_id("show", title_key or event.get("title") or "", venue_key or event.get("source") or "", city)
    event["canonical_event_id"] = make_stable_id(
        "event",
        event["canonical_show_id"],
        event.get("date") or "",
        event.get("time") or "all-day",
        venue_key or event.get("source") or "",
    )


def enrich_events(events: list[dict[str, Any]]) -> None:
    for event in events:
        event["legacy_id"] = event.get("id") or ""
        event["legacy_show_id"] = event.get("show_id") or ""
        event["title"] = clean_spaces(event["title"])
        event["short_title"] = extract_short_title(event["title"])
        event["description"] = clean_spaces(event.get("description") or "")
        event["cast_text"] = extract_cast_text(event["title"], event["description"])
        event["venue_name"] = clean_spaces(event.get("venue_name") or event.get("venue") or "")
        event["venue"] = event["venue_name"]
        event["city"] = clean_spaces(event.get("city") or event.get("connector_city") or "")
        event["district"] = clean_spaces(event.get("district") or infer_district_for_city(event["venue_name"], event["city"]))
        event["connector_key"] = clean_spaces(event.get("connector_key") or event.get("source_key") or "")
        event["connector_kind"] = clean_spaces(event.get("connector_kind") or CONNECTOR_KIND_VENUE)
        event["category"] = normalize_category(
            event.get("category") or event.get("genre"),
            title=event["title"],
            description=event["description"],
        )
        event["genre"] = event["category"]
        event["starts_at"] = to_event_iso(event["date"], event.get("time"))
        _build_canonical_ids(event)
        raw_offers = list(event.get("ticket_offers") or [build_default_ticket_offer(event)])
        event["ticket_offers"] = [_normalize_ticket_offer(offer, event) for offer in raw_offers]


def _dedupe_ticket_offers(offers: list[dict[str, Any]]) -> list[dict[str, Any]]:
    deduped: dict[str, dict[str, Any]] = {}
    for offer in offers:
        key = offer.get("id") or make_stable_id(
            "ticket",
            offer.get("event_id") or "",
            offer.get("platform_key") or "",
            offer.get("booking_url") or "",
        )
        deduped.setdefault(key, offer)
    items = list(deduped.values())
    items.sort(key=lambda item: (item.get("platform_name") or "", item.get("price_min") or 99999, item.get("price_summary") or ""))
    return items


def merge_events(raw_events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    grouped: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for event in raw_events:
        grouped[event["canonical_event_id"]].append(event)

    merged: list[dict[str, Any]] = []
    for merged_id, candidate_events in grouped.items():
        ordered_candidates = sorted(candidate_events, key=_event_anchor_key)
        anchor = ordered_candidates[0]
        offers = _dedupe_ticket_offers([offer for event in ordered_candidates for offer in event.get("ticket_offers") or []])
        source_keys = dedupe_preserve_order([event.get("source_key") or "" for event in ordered_candidates])
        connector_keys = dedupe_preserve_order([event.get("connector_key") or "" for event in ordered_candidates])
        source_labels = dedupe_preserve_order([event.get("source") or "" for event in ordered_candidates])
        merged_event = dict(anchor)
        merged_event["id"] = merged_id
        merged_event["show_id"] = anchor["canonical_show_id"]
        merged_event["source_keys"] = source_keys
        merged_event["connector_keys"] = connector_keys
        merged_event["source_labels"] = source_labels
        merged_event["ticket_offers"] = offers
        merged_event["platform_count"] = len(offers)
        merged_event["price"] = summarize_prices([offer.get("price_summary") or "" for offer in offers] or [anchor.get("price") or ""])
        merged_event["status"] = summarize_ticket_offer_status(offers, fallback=anchor.get("status") or "")
        merged_event["booking_url"] = clean_spaces(
            anchor.get("booking_url")
            or next((offer.get("booking_url") for offer in offers if offer.get("booking_url")), "")
            or anchor.get("detail_url")
            or ""
        )
        merged_event["raw_payload"] = {
            "merged_source_ids": [event.get("legacy_id") or event.get("id") or "" for event in ordered_candidates],
            "source_keys": source_keys,
            "connector_keys": connector_keys,
        }
        merged.append(merged_event)

    merged.sort(key=sort_key)
    return merged


def enrich_signals(signals: list[dict[str, Any]], generated_at: datetime) -> list[dict[str, Any]]:
    deduped: dict[str, dict[str, Any]] = {}
    for signal in signals:
        signal["title"] = clean_spaces(signal.get("title") or "")
        signal["summary"] = clean_spaces(signal.get("summary") or "")
        signal["url"] = clean_spaces(signal.get("url") or "")
        signal["captured_at"] = signal.get("captured_at") or generated_at.isoformat()
        signal["source_type"] = signal.get("source_type") or SOURCE_TYPE_OFFICIAL_CLOSED
        signal["credibility_level"] = signal.get("credibility_level") or "official"
        signal["match_status"] = signal.get("match_status") or SIGNAL_MATCH_STATUS_UNMATCHED
        signal["raw_payload"] = dict(signal.get("raw_payload") or {})
        signal_id = signal.get("id")
        if signal_id and signal["title"] and signal["url"]:
            deduped.setdefault(signal_id, signal)
    items = list(deduped.values())
    items.sort(key=signal_sort_key, reverse=True)
    return items


def mark_new_items(events: list[dict[str, Any]], known_ids: set[str], previous_payload: dict[str, Any] | None) -> None:
    previous_show_ids = {
        event.get("show_id") or ""
        for event in (previous_payload or {}).get("events", [])
        if event.get("show_id")
    }
    for event in events:
        event["is_new"] = event["id"] not in known_ids
        event["is_new_show"] = event["show_id"] not in previous_show_ids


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


def _build_show_metadata(events: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    metadata: dict[str, dict[str, Any]] = {}
    for show_id, show_events in _group_events_by_show(events).items():
        anchor = show_events[0]
        titles = dedupe_preserve_order([anchor.get("title") or "", anchor.get("short_title") or ""])
        metadata[show_id] = {
            "show_id": show_id,
            "title": anchor["title"],
            "short_title": anchor["short_title"],
            "source": anchor["source"],
            "source_key": anchor["source_key"],
            "poster_url": anchor["poster_url"],
            "titles": titles,
        }
    return metadata


def match_signals_to_shows(signals: list[dict[str, Any]], events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    show_metadata = _build_show_metadata(events)
    title_candidates: list[tuple[str, str]] = []
    for show_id, meta in show_metadata.items():
        for value in meta["titles"]:
            normalized = normalize_match_text(value)
            if len(normalized) >= 2:
                title_candidates.append((normalized, show_id))
    title_candidates.sort(key=lambda item: len(item[0]), reverse=True)

    for signal in signals:
        raw_payload = dict(signal.get("raw_payload") or {})
        explicit_show_id = raw_payload.get("show_id")
        candidate_show_ids: list[str] = []

        if explicit_show_id and explicit_show_id in show_metadata:
            candidate_show_ids = [explicit_show_id]
        else:
            haystack = normalize_match_text(" ".join([signal.get("title") or "", signal.get("summary") or ""]))
            for candidate_title, show_id in title_candidates:
                if candidate_title and candidate_title in haystack:
                    candidate_show_ids.append(show_id)
            candidate_show_ids = list(dict.fromkeys(candidate_show_ids))

        raw_payload["candidate_show_ids"] = candidate_show_ids
        signal["raw_payload"] = raw_payload

        if len(candidate_show_ids) == 1:
            signal["show_id"] = candidate_show_ids[0]
            signal["match_status"] = SIGNAL_MATCH_STATUS_MATCHED
        else:
            signal["show_id"] = None
            signal["match_status"] = SIGNAL_MATCH_STATUS_UNMATCHED

    signals.sort(key=signal_sort_key, reverse=True)
    return signals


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
            summary = f"新增演出，已发现 {len(current_show_events)} 场：{summarize_slot_labels(current_show_events)}"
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


def build_source_update_changes(
    signals: list[dict[str, Any]],
    previous_signal_ids: set[str] | None,
    events: list[dict[str, Any]],
    generated_at: datetime,
) -> list[dict[str, Any]]:
    show_metadata = _build_show_metadata(events)
    previous_signal_ids = previous_signal_ids or set()
    changes: list[dict[str, Any]] = []

    for signal in signals:
        signal_id = signal.get("id") or ""
        show_id = signal.get("show_id")
        if signal_id in previous_signal_ids or not show_id or signal.get("match_status") != SIGNAL_MATCH_STATUS_MATCHED:
            continue

        meta = show_metadata.get(show_id)
        if not meta:
            continue

        prefix = "平台动态更新" if signal.get("source_type") == SOURCE_TYPE_TICKETING_PLATFORM else "官方动态更新"
        changes.append(
            make_change_entry(
                show_id=show_id,
                show_title=meta["title"],
                show_short_title=meta["short_title"],
                show_source=meta["source"],
                show_poster_url=meta["poster_url"],
                change_type="source_update",
                label="动态更新",
                summary=f"{prefix}：{signal.get('title') or ''}",
                detected_at=generated_at,
            )
        )

    changes.sort(key=lambda item: (item["detected_at"], item["show_short_title"]), reverse=True)
    return changes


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


def _build_ticketing_offers(events: list[dict[str, Any]], generated_at: datetime) -> list[dict[str, Any]]:
    offers: list[dict[str, Any]] = []
    for event in events:
        for offer in event.get("ticket_offers") or []:
            item = dict(offer)
            item["captured_at"] = item.get("captured_at") or generated_at.isoformat()
            item["event_id"] = event["id"]
            item["show_id"] = event["show_id"]
            item["source_key"] = event["source_key"]
            item["connector_key"] = item.get("connector_key") or event.get("connector_key") or ""
            item["connector_kind"] = item.get("connector_kind") or event.get("connector_kind") or ""
            item["date"] = event["date"]
            item["time"] = event.get("time")
            item["time_label"] = event.get("time_label") or ""
            item["venue_name"] = event.get("venue_name") or ""
            item["district"] = event.get("district") or ""
            item["category"] = event.get("category") or ""
            item["city"] = event.get("city") or ""
            item["title"] = event.get("title") or ""
            item["short_title"] = event.get("short_title") or ""
            offers.append(item)
    offers.sort(key=lambda item: (item.get("date") or "", item.get("time") or "99:99", item.get("platform_name") or ""))
    return offers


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
        venues = dedupe_preserve_order([event.get("venue_name") or event.get("venue") or "" for event in show_events])
        show_changes = sorted(changes_by_show.get(show_id, []), key=lambda item: item["detected_at"], reverse=True)
        platforms = dedupe_preserve_order(
            [
                offer.get("platform_name") or ""
                for event in show_events
                for offer in event.get("ticket_offers") or []
            ]
        )
        price_values = [
            offer.get("price_summary") or ""
            for event in show_events
            for offer in event.get("ticket_offers") or []
        ] or [event.get("price") or "" for event in show_events]
        status_values = [
            {"status": offer.get("status") or ""}
            for event in show_events
            for offer in event.get("ticket_offers") or []
        ]

        shows.append(
            {
                "id": show_id,
                "title": first_event["title"],
                "short_title": first_event["short_title"],
                "genre": first_event["genre"],
                "category": first_event["category"],
                "source": first_event["source"],
                "source_key": first_event["source_key"],
                "connector_key": first_event.get("connector_key") or "",
                "connector_kind": first_event.get("connector_kind") or "",
                "city": first_event.get("city") or "",
                "district": first_event.get("district") or "",
                "venue_name": first_event.get("venue_name") or first_event.get("venue") or "",
                "poster_url": first_event["poster_url"],
                "detail_url": first_event["detail_url"],
                "booking_url": first_event["booking_url"],
                "source_reference": first_event["source_reference"],
                "cast_text": cast_candidates[0] if cast_candidates else "",
                "next_event_at": first_event["starts_at"],
                "next_event_date": first_event["date"],
                "next_event_time": first_event.get("time"),
                "next_event_label": pretty_event_slot(first_event),
                "price_summary": summarize_prices(price_values),
                "status_summary": summarize_ticket_offer_status(status_values, fallback=summarize_status(show_events)),
                "venue_summary": " / ".join(venues[:2]) + (f" 等{len(venues)}个场馆" if len(venues) > 2 else ""),
                "event_count": len(show_events),
                "platform_count": len(platforms),
                "available_platforms": platforms,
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


def _build_filter_values(events: list[dict[str, Any]]) -> dict[str, list[str]]:
    categories = dedupe_preserve_order([event.get("category") or "" for event in events])
    venues = dedupe_preserve_order([event.get("venue_name") or event.get("venue") or "" for event in events])
    districts = dedupe_preserve_order([event.get("district") or "" for event in events])
    catalog_cities = [
        connector.get("city") or ""
        for connector in get_connector_catalog()
        if connector.get("status") != "disabled" and connector.get("city") not in {"", "全国"}
    ]
    cities = dedupe_preserve_order([event.get("city") or "" for event in events] + catalog_cities)
    connector_kinds = dedupe_preserve_order([event.get("connector_kind") or "" for event in events])
    return {
        "cities": cities,
        "categories": categories,
        "venues": venues,
        "districts": districts,
        "connector_kinds": connector_kinds,
    }


def build_payload(
    *,
    events: list[dict[str, Any]],
    shows: list[dict[str, Any]],
    changes: list[dict[str, Any]],
    signals: list[dict[str, Any]],
    current_changes: list[dict[str, Any]],
    ticketing_offers: list[dict[str, Any]],
    connector_runs: list[dict[str, Any]],
    generated_at: datetime,
    notes: list[str],
) -> dict[str, Any]:
    months = sorted({event["date"][:7] for event in events})
    by_source: dict[str, int] = defaultdict(int)
    by_category: dict[str, int] = defaultdict(int)
    for event in events:
        by_source[event["source"]] += 1
        by_category[event["category"]] += 1
    filter_values = _build_filter_values(events)

    return {
        "app_title": APP_TITLE,
        "app_description": APP_DESCRIPTION,
        "generated_at": generated_at.isoformat(),
        "generated_at_label": generated_at.strftime("%Y-%m-%d %H:%M"),
        "sources": get_source_options(),
        "connectors": get_connector_catalog(),
        "connector_runs": connector_runs,
        "cities": filter_values["cities"],
        "categories": filter_values["categories"],
        "venues": filter_values["venues"],
        "districts": filter_values["districts"],
        "connector_kinds": filter_values["connector_kinds"],
        "stats": {
            "event_count": len(events),
            "show_count": len(shows),
            "new_event_count": sum(1 for event in events if event["is_new"]),
            "new_show_count": sum(1 for show in shows if show["is_new_show"]),
            "recent_change_count": len(current_changes),
            "changed_show_count": len({change["show_id"] for change in current_changes}),
            "by_source": dict(by_source),
            "by_genre": dict(by_category),
            "by_category": dict(by_category),
        },
        "months": months,
        "notes": notes,
        "shows": shows,
        "events": events,
        "changes": changes,
        "signals": signals,
        "ticketing_offers": ticketing_offers,
    }


def _collect_items(label: str, fetcher: Any) -> tuple[list[Any], str | None]:
    try:
        return list(fetcher()), None
    except Exception as exc:
        return [], f"{label} 同步失败：{exc.__class__.__name__}"


def _build_connector_run_catalog() -> dict[str, dict[str, Any]]:
    return {
        connector["key"]: {
            **connector,
            "event_count": 0,
            "signal_count": 0,
            "event_sync_status": "skipped",
            "signal_sync_status": "skipped",
            "last_error": "",
        }
        for connector in get_connector_catalog()
    }


def run_pipeline(
    *,
    previous_payload: dict[str, Any] | None = None,
    previous_ticketing_state_by_event: dict[str, dict[str, Any]] | None = None,
    previous_signal_ids: set[str] | None = None,
    today: str | None = None,
) -> dict[str, Any]:
    today_value = datetime.now(TZ).date()
    if today:
        today_value = datetime.strptime(today, "%Y-%m-%d").date()

    notes = list(NOTES)
    connector_runs = _build_connector_run_catalog()

    fetched_events: list[dict[str, Any]] = []
    for connector in get_event_connectors():
        connector_events, note = _collect_items(f"{connector.label}演出来源", lambda connector=connector: connector.fetch_events(today_value))
        run_entry = connector_runs[connector.key]
        run_entry["event_sync_status"] = "failed" if note else "success"
        run_entry["event_count"] = len(connector_events)
        if note:
            run_entry["last_error"] = note
        if note:
            notes.append(note)
        fetched_events.extend(
            {
                **dict(event),
                "connector_city": connector.city,
            }
            for event in connector_events
        )

    raw_events = [dict(event) for event in fetched_events]
    raw_events.sort(key=sort_key)
    enrich_events(raw_events)
    raw_events = [event for event in raw_events if event.get("date") and event["date"] >= today_value.isoformat()]
    events = merge_events(raw_events)
    mark_new_items(events, previous_event_ids(previous_payload), previous_payload)

    generated_at = datetime.now(TZ).replace(second=0, microsecond=0)
    fetched_signals: list[dict[str, Any]] = []
    for connector in get_signal_connectors():
        connector_signals, note = _collect_items(f"{connector.label}动态来源", connector.fetch_signals)
        run_entry = connector_runs[connector.key]
        run_entry["signal_sync_status"] = "failed" if note else "success"
        run_entry["signal_count"] = len(connector_signals)
        if note and not run_entry["last_error"]:
            run_entry["last_error"] = note
        if note:
            notes.append(note)
        fetched_signals.extend(dict(signal) for signal in connector_signals)

    signals = enrich_signals([dict(signal) for signal in fetched_signals], generated_at)
    signals = match_signals_to_shows(signals, events)

    schedule_changes = build_schedule_changes(events, previous_payload, generated_at)
    ticketing_changes = build_ticketing_changes(events, previous_ticketing_state_by_event, generated_at)
    source_update_changes = build_source_update_changes(signals, previous_signal_ids, events, generated_at)
    current_changes = sorted(
        schedule_changes + ticketing_changes + source_update_changes,
        key=lambda item: (item["detected_at"], item["show_short_title"]),
        reverse=True,
    )
    changes = merge_change_history(previous_payload, current_changes)
    shows = build_shows(events, changes)
    ticketing_offers = _build_ticketing_offers(events, generated_at)
    payload = build_payload(
        events=events,
        shows=shows,
        changes=changes,
        signals=signals,
        current_changes=current_changes,
        ticketing_offers=ticketing_offers,
        connector_runs=list(connector_runs.values()),
        generated_at=generated_at,
        notes=notes,
    )
    show_source_keys = {show["id"]: show.get("source_key", "") for show in payload["shows"]}
    for change in payload["changes"]:
        change.setdefault("source_key", show_source_keys.get(change["show_id"], ""))
    return payload
