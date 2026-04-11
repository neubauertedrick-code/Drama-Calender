from __future__ import annotations

import json
from datetime import date

from ..common import (
    BEIJING_CITY,
    CONNECTOR_KIND_VENUE,
    FetchedEvent,
    clean_spaces,
    fetch_json,
    infer_beijing_district,
    normalize_category,
    normalize_url,
    parse_date,
    parse_time_from_text,
)


BJRY_API = "https://www.bjry.com/api/open/portal/repertoire/getRep"


def parse_bjry_dates(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        values = json.loads(raw)
        if isinstance(values, list):
            return [parse_date(str(item)) for item in values]
    except json.JSONDecodeError:
        pass
    return []


def fetch_events(today_value: date) -> list[FetchedEvent]:
    events: list[FetchedEvent] = []
    seen_ids: set[str] = set()
    page = 1
    total_pages = 1

    while page <= total_pages:
        payload = {
            "pageNo": page,
            "pageSize": 100,
            "condition": {
                "performanceTime": today_value.isoformat(),
                "status": 1,
            },
        }
        data = fetch_json(BJRY_API, method="POST", payload=payload)
        page_data = data.get("data") or {}
        total_pages = int(page_data.get("totalPage") or 1)
        for show in page_data.get("data", []):
            show_id = show.get("id")
            if not show_id:
                continue
            performance_dates = parse_bjry_dates(show.get("performanceTime"))
            start_time = parse_time_from_text(show.get("timeDesc"))
            title = clean_spaces(show.get("repertoireName") or "")
            description = clean_spaces(show.get("timeDesc") or "")
            venue_name = clean_spaces(show.get("theatresName") or "")
            status = clean_spaces(show.get("statusName") or show.get("saleStatus") or show.get("ticketStatus") or "售票中")
            for performance_date in performance_dates:
                event_id = f"bjry-{show_id}-{performance_date}-{start_time or 'allday'}"
                if event_id in seen_ids:
                    continue
                seen_ids.add(event_id)
                events.append(
                    {
                        "id": event_id,
                        "show_id": f"bjry-{show_id}",
                        "title": title,
                        "genre": "话剧",
                        "category": normalize_category("话剧", title=title, description=description),
                        "source": "北京人民艺术剧院",
                        "source_key": "bjry",
                        "connector_key": "bjry_official",
                        "connector_kind": CONNECTOR_KIND_VENUE,
                        "venue": venue_name,
                        "venue_name": venue_name,
                        "district": infer_beijing_district(venue_name),
                        "city": BEIJING_CITY,
                        "date": performance_date,
                        "time": start_time,
                        "time_label": start_time or "时间待定",
                        "status": status,
                        "price": clean_spaces(show.get("price") or ""),
                        "booking_url": "http://piao.bjry.com/",
                        "detail_url": f"https://www.bjry.com/#/performance/detail/{show_id}",
                        "poster_url": normalize_url(show.get("image") or ""),
                        "description": description,
                        "raw_time_desc": description,
                        "source_reference": "https://www.bjry.com/#/performance/index",
                    }
                )
        page += 1

    return events
