from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = ROOT / "output"
OUTPUT_JSON = OUTPUT_DIR / "shows.json"
OUTPUT_HTML = OUTPUT_DIR / "index.html"
OUTPUT_ICS = OUTPUT_DIR / "beijing_theatre_calendar.ics"
OUTPUT_SUMMARY = OUTPUT_DIR / "summary.md"
OUTPUT_CSS = OUTPUT_DIR / "styles.css"
OUTPUT_APP_JS = OUTPUT_DIR / "app.js"
OUTPUT_MANIFEST = OUTPUT_DIR / "manifest.webmanifest"
OUTPUT_SW = OUTPUT_DIR / "sw.js"
OUTPUT_ICON = OUTPUT_DIR / "icon.svg"
OUTPUT_ICON_MASKABLE = OUTPUT_DIR / "icon-maskable.svg"
OUTPUT_NOJEKYLL = OUTPUT_DIR / ".nojekyll"

APP_TITLE = "Beijing Theatre Planner"
APP_DESCRIPTION = "面向北京音乐剧和话剧爱好者的手机端购票决策台，帮你在月历里发现剧目、标记想看，并快速看到排期与票务变化。"
NOTES = [
    "数据来自国家大剧院与北京人艺的官方公开页面或公开接口。",
    "票务状态、票价与临时加场可能随官方页面变化，请以下方链接为准。",
    "卡司信息为自动提取的辅助信息，缺失或未识别时不代表官方未公布。",
]
SOURCE_OPTIONS = [
    {"key": "all", "label": "全部"},
    {"key": "ncpa", "label": "国家大剧院"},
    {"key": "bjry", "label": "北京人艺"},
]
CHANGE_HISTORY_LIMIT = 180

try:
    TZ = ZoneInfo("Asia/Shanghai")
except ZoneInfoNotFoundError:
    TZ = timezone(timedelta(hours=8))

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/123.0.0.0 Safari/537.36"
)

NCPA_SEARCH_URL = "https://www.chncpa.org/was5/web/search?channelid=242606&page={page}&searchword={searchword}"
NCPA_PRODUCT_API = "https://openapi.chncpa.org/product/detail?productId={product_id}&channel=pc"
BJRY_API = "https://www.bjry.com/api/open/portal/repertoire/getRep"


@dataclass(frozen=True)
class SourceConfig:
    key: str
    name: str
    genre: str


NCPA_CONFIGS = [
    SourceConfig(key="41", name="国家大剧院", genre="话剧"),
    SourceConfig(key="191", name="国家大剧院", genre="音乐剧"),
]


def fetch_text(
    url: str,
    *,
    method: str = "GET",
    body: bytes | None = None,
    headers: dict[str, str] | None = None,
) -> str:
    request_headers = {
        "User-Agent": USER_AGENT,
        "Accept": "text/html,application/json;q=0.9,*/*;q=0.8",
    }
    if headers:
        request_headers.update(headers)
    request = Request(url, data=body, headers=request_headers, method=method)

    try:
        with urlopen(request, timeout=45) as response:
            encoding = response.headers.get_content_charset() or "utf-8"
            return response.read().decode(encoding, errors="replace")
    except Exception:
        curl_command = [
            "curl.exe",
            "-L",
            "--silent",
            "--show-error",
            "--compressed",
            "--max-time",
            "45",
            "-X",
            method,
        ]
        for key, value in request_headers.items():
            curl_command.extend(["-H", f"{key}: {value}"])
        if body is not None:
            curl_command.extend(["--data-binary", body.decode("utf-8")])
        curl_command.append(url)
        result = subprocess.run(curl_command, capture_output=True, check=True)
        return result.stdout.decode("utf-8", errors="replace")


def fetch_json(url: str, *, method: str = "GET", payload: dict[str, Any] | None = None) -> dict[str, Any]:
    body = None
    headers = {"Accept": "application/json,*/*;q=0.8"}
    if payload is not None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = "application/json"
    return json.loads(fetch_text(url, method=method, body=body, headers=headers))


def strip_tags(value: str) -> str:
    return re.sub(r"<[^>]+>", "", value).strip()


def clean_spaces(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip()


def normalize_url(url: str) -> str:
    if not url:
        return ""
    if url.startswith("//"):
        return f"https:{url}"
    return url


def normalize_compare_text(value: str | None) -> str:
    if not value:
        return ""
    return re.sub(r"\s+", "", value).strip().lower()


def parse_date(value: str) -> str:
    value = value.strip().replace(".", "-").replace("/", "-")
    return datetime.strptime(value, "%Y-%m-%d").date().isoformat()


def parse_ncpa_datetime_label(label: str) -> tuple[str, str | None]:
    match = re.search(r"(\d{4}-\d{2}-\d{2}).*?(\d{2}:\d{2})?$", label)
    if not match:
        raise ValueError(f"Unexpected NCPA session label: {label}")
    return match.group(1), match.group(2)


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


def parse_time_from_text(text: str | None) -> str | None:
    if not text:
        return None
    match = re.search(r"(\d{1,2})[:：](\d{2})", text)
    if not match:
        return None
    hours = int(match.group(1))
    minutes = int(match.group(2))
    if "下午" in text or "晚" in text:
        if hours < 12:
            hours += 12
    if "中午" in text and hours < 11:
        hours += 12
    return f"{hours:02d}:{minutes:02d}"


def sort_key(event: dict[str, Any]) -> tuple[str, str, str]:
    return event["date"], event.get("time") or "99:99", event["title"]


def load_previous_payload() -> dict[str, Any] | None:
    if not OUTPUT_JSON.exists():
        return None
    try:
        return json.loads(OUTPUT_JSON.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return None


def previous_event_ids(previous_payload: dict[str, Any] | None) -> set[str]:
    if not previous_payload:
        return set()
    return {event.get("id", "") for event in previous_payload.get("events", []) if event.get("id")}


def parse_ncpa_search_results(html_text: str) -> tuple[list[dict[str, str]], int]:
    pattern = re.compile(
        r'<div class="con clearfix">\s*'
        r'<a href="(?P<link>[^"]+)" class="pic" target="_blank"><img src="(?P<image>[^"]+)"\s*/></a>\s*'
        r'<div class="text">\s*'
        r'<h3><a href="[^"]+" target="_blank">(?P<title>.*?)</a></h3>\s*'
        r'<ul>\s*'
        r'<li>.*?<span class="date">(?P<date_range>.*?)</span></li>\s*'
        r'<li>.*?<span class="date">(?P<price>.*?)</span></li>\s*'
        r'<li>.*?演出剧场：<span>(?P<venue>.*?)</span>',
        re.S,
    )
    products: list[dict[str, str]] = []
    for match in pattern.finditer(html_text):
        link = normalize_url(match.group("link"))
        product_id_match = re.search(r"id=(\d+)", link)
        if not product_id_match:
            continue
        products.append(
            {
                "product_id": product_id_match.group(1),
                "title": clean_spaces(strip_tags(match.group("title"))),
                "image": normalize_url(match.group("image")),
                "price": clean_spaces(strip_tags(match.group("price"))),
                "venue": clean_spaces(strip_tags(match.group("venue"))),
                "detail_url": link,
            }
        )
    page_match = re.search(r'id="pagenum_per" value="(\d+)"', html_text)
    total_pages = int(page_match.group(1)) if page_match else 1
    return products, total_pages


def fetch_ncpa_products(today_value: date) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    seen_event_ids: set[str] = set()

    for config in NCPA_CONFIGS:
        search_expr = f"jssj>='{today_value.isoformat()}' and yclb='{config.key}'"
        searchword = quote(search_expr, safe="")
        page = 1
        total_pages = 1
        basic_products: dict[str, dict[str, str]] = {}

        while page <= total_pages:
            html_text = fetch_text(NCPA_SEARCH_URL.format(page=page, searchword=searchword))
            products, total_pages = parse_ncpa_search_results(html_text)
            for product in products:
                basic_products[product["product_id"]] = product
            page += 1

        for product_id, product in basic_products.items():
            detail = fetch_json(NCPA_PRODUCT_API.format(product_id=product_id))
            detail_data = detail.get("data") or {}
            for session in detail_data.get("calendar") or []:
                event_id = f"ncpa-{product_id}-{session['sessionId']}"
                if event_id in seen_event_ids:
                    continue
                seen_event_ids.add(event_id)
                session_date, session_time = parse_ncpa_datetime_label(session["sessionDate"])
                price_names = [price["name"] for price in session.get("sessionPrices", []) if price.get("name")]
                events.append(
                    {
                        "id": event_id,
                        "show_id": f"ncpa-{product_id}",
                        "title": clean_spaces(detail_data.get("productName") or product["title"]),
                        "genre": config.genre,
                        "source": config.name,
                        "source_key": "ncpa",
                        "venue": clean_spaces(detail_data.get("venueName") or product["venue"]),
                        "date": session_date,
                        "time": session_time,
                        "time_label": session["sessionDate"],
                        "status": clean_spaces(session.get("sessionSaleStatus") or detail_data.get("productSaleStatus") or ""),
                        "price": clean_spaces(" / ".join(price_names) if price_names else product["price"]),
                        "booking_url": f"https://wticket.chncpa.org/product.html?id={product_id}",
                        "detail_url": f"https://wticket.chncpa.org/product.html?id={product_id}",
                        "poster_url": normalize_url(detail_data.get("productImageMax") or product["image"]),
                        "description": clean_spaces(detail_data.get("productPageDescription") or ""),
                        "raw_time_desc": clean_spaces(detail_data.get("sessionStartTimes") or ""),
                        "source_reference": f"https://www.chncpa.org/searchall/?typey={config.key}&typec=",
                    }
                )
    return events


def fetch_bjry_products(today_value: date) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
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
            performance_dates = parse_bjry_dates(show.get("performanceTime"))
            start_time = parse_time_from_text(show.get("timeDesc"))
            title = clean_spaces(show.get("repertoireName") or "")
            description = clean_spaces(show.get("timeDesc") or "")
            status = clean_spaces(
                show.get("statusName")
                or show.get("saleStatus")
                or show.get("ticketStatus")
                or "售票中"
            )
            for performance_date in performance_dates:
                event_id = f"bjry-{show['id']}-{performance_date}-{start_time or 'allday'}"
                if event_id in seen_ids:
                    continue
                seen_ids.add(event_id)
                events.append(
                    {
                        "id": event_id,
                        "show_id": f"bjry-{show['id']}",
                        "title": title,
                        "genre": "话剧",
                        "source": "北京人民艺术剧院",
                        "source_key": "bjry",
                        "venue": clean_spaces(show.get("theatresName") or ""),
                        "date": performance_date,
                        "time": start_time,
                        "time_label": start_time or "时间待定",
                        "status": status,
                        "price": clean_spaces(show.get("price") or ""),
                        "booking_url": "http://piao.bjry.com/",
                        "detail_url": f"https://www.bjry.com/#/performance/detail/{show['id']}",
                        "poster_url": normalize_url(show.get("image") or ""),
                        "description": description,
                        "raw_time_desc": description,
                        "source_reference": "https://www.bjry.com/#/performance/index",
                    }
                )
        page += 1

    return events


def extract_short_title(title: str) -> str:
    title = clean_spaces(title)
    matches = re.findall(r"《([^》]+)》", title)
    if matches:
        return matches[-1].strip()
    return title


def extract_cast_text(title: str, description: str) -> str:
    title = clean_spaces(title)
    description = clean_spaces(description)
    patterns = [
        r"该剧由(.+?)为您呈现",
        r"卡司[：:]\s*(.+?)(?:。|；|$)",
        r"主演[：:]\s*(.+?)(?:。|；|$)",
    ]

    for text in (description, title):
        for pattern in patterns:
            match = re.search(pattern, text)
            if match:
                return clean_spaces(match.group(1))

    if any(keyword in title for keyword in ("主演", "导演", "领衔", "卡司")) and "《" in title:
        prefix = clean_spaces(title.split("《", 1)[0].strip(" ，,"))
        if prefix:
            prefix = re.sub(r"(话剧|音乐剧|舞台剧|儿童剧|原创音乐剧)\s*$", "", prefix).strip(" ，,：:")
            return clean_spaces(prefix)
    return ""


def to_event_iso(value_date: str, value_time: str | None) -> str:
    dt_time = time.fromisoformat(value_time) if value_time else time(23, 59)
    dt = datetime.combine(datetime.strptime(value_date, "%Y-%m-%d").date(), dt_time, TZ)
    return dt.isoformat()


def enrich_events(events: list[dict[str, Any]]) -> None:
    for event in events:
        event["title"] = clean_spaces(event["title"])
        event["short_title"] = extract_short_title(event["title"])
        event["description"] = clean_spaces(event.get("description") or "")
        event["cast_text"] = extract_cast_text(event["title"], event["description"])
        event["starts_at"] = to_event_iso(event["date"], event.get("time"))


def pretty_event_slot(event: dict[str, Any]) -> str:
    month = int(event["date"][5:7])
    day = int(event["date"][8:10])
    if event.get("time"):
        return f"{month}月{day}日 {event['time']}"
    return f"{month}月{day}日 全天"


def summarize_slot_labels(events: list[dict[str, Any]], limit: int = 3) -> str:
    labels = [pretty_event_slot(event) for event in sorted(events, key=sort_key)]
    if not labels:
        return ""
    preview = labels[:limit]
    if len(labels) > limit:
        preview.append(f"等{len(labels)}场")
    return "、".join(preview)


def extract_price_numbers(value: str) -> list[int]:
    numbers = [int(item) for item in re.findall(r"\d{2,4}", value)]
    return [number for number in numbers if 20 <= number <= 5000]


def summarize_prices(values: list[str]) -> str:
    price_numbers: list[int] = []
    for value in values:
        price_numbers.extend(extract_price_numbers(value))
    unique_numbers = sorted(set(price_numbers))
    if unique_numbers:
        if len(unique_numbers) == 1:
            return f"¥{unique_numbers[0]}"
        return f"¥{unique_numbers[0]} - ¥{unique_numbers[-1]}"
    cleaned = [clean_spaces(value) for value in values if clean_spaces(value)]
    if cleaned:
        return cleaned[0]
    return "以官网为准"


def summarize_status(events: list[dict[str, Any]]) -> str:
    for event in sorted(events, key=sort_key):
        status = clean_spaces(event.get("status") or "")
        if status:
            return status
    return "以官网为准"


def dedupe_preserve_order(values: list[str]) -> list[str]:
    seen: set[str] = set()
    ordered: list[str] = []
    for value in values:
        cleaned = clean_spaces(value)
        if not cleaned or cleaned in seen:
            continue
        seen.add(cleaned)
        ordered.append(cleaned)
    return ordered


def mark_new_items(events: list[dict[str, Any]], known_ids: set[str]) -> None:
    seen_shows = {"-".join(event_id.split("-")[:2]) for event_id in known_ids}
    for event in events:
        event["is_new"] = event["id"] not in known_ids
        event["is_new_show"] = event["show_id"] not in seen_shows


def event_slot_key(event: dict[str, Any]) -> str:
    return "|".join(
        [
            event["date"],
            event.get("time") or "all-day",
            normalize_compare_text(event.get("venue")),
        ]
    )


def event_schedule_signature(events: list[dict[str, Any]]) -> dict[str, tuple[str, ...]]:
    grouped: dict[str, list[str]] = defaultdict(list)
    for event in events:
        grouped[event["date"]].append(f"{event.get('time') or 'all-day'}@{normalize_compare_text(event.get('venue'))}")
    return {day: tuple(sorted(items)) for day, items in grouped.items()}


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


def build_current_changes(
    events: list[dict[str, Any]],
    previous_payload: dict[str, Any] | None,
    generated_at: datetime,
) -> list[dict[str, Any]]:
    previous_events = previous_payload.get("events", []) if previous_payload else []
    previous_by_show: dict[str, list[dict[str, Any]]] = defaultdict(list)
    current_by_show: dict[str, list[dict[str, Any]]] = defaultdict(list)

    for event in previous_events:
        if event.get("show_id"):
            previous_by_show[event["show_id"]].append(event)
    for event in events:
        current_by_show[event["show_id"]].append(event)

    current_changes: list[dict[str, Any]] = []

    for show_id, current_show_events in current_by_show.items():
        current_show_events.sort(key=sort_key)
        previous_show_events = sorted(previous_by_show.get(show_id, []), key=sort_key)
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

        ticket_parts: list[str] = []
        common_keys = sorted(previous_slots.keys() & current_slots.keys())
        price_updates: list[str] = []
        status_updates: list[str] = []
        for key in common_keys:
            previous_event = previous_slots[key]
            current_event = current_slots[key]
            if normalize_compare_text(previous_event.get("price")) != normalize_compare_text(current_event.get("price")):
                price_updates.append(pretty_event_slot(current_event))
            if normalize_compare_text(previous_event.get("status")) != normalize_compare_text(current_event.get("status")):
                status_updates.append(
                    f"{pretty_event_slot(current_event)} {clean_spaces(previous_event.get('status') or '待定')} → {clean_spaces(current_event.get('status') or '待定')}"
                )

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
    by_source = defaultdict(int)
    by_genre = defaultdict(int)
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


def escape_ics_text(value: str) -> str:
    return (
        value.replace("\\", "\\\\")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("\n", "\\n")
    )


def format_ics_dt(value_date: str, value_time: str | None) -> str:
    if not value_time:
        return f"DTSTART;VALUE=DATE:{value_date.replace('-', '')}"
    dt = datetime.combine(datetime.strptime(value_date, "%Y-%m-%d").date(), time.fromisoformat(value_time))
    return f"DTSTART:{dt.strftime('%Y%m%dT%H%M%S')}"


def build_ics(events: list[dict[str, Any]], generated_at: datetime) -> str:
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Codex//Beijing Theatre Mobile Planner//CN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        f"X-WR-CALNAME:{escape_ics_text(APP_TITLE)}",
        "X-WR-TIMEZONE:Asia/Shanghai",
    ]
    stamp = generated_at.strftime("%Y%m%dT%H%M%S")
    for event in events:
        title = event["short_title"]
        if event.get("time"):
            title = f"{title} ({event['time']})"
        description = "\n".join(
            [
                f"来源：{event['source']}",
                f"类型：{event['genre']}",
                f"剧场：{event['venue'] or '以官网为准'}",
                f"票价：{event['price'] or '以官网为准'}",
                f"状态：{event['status'] or '以官网为准'}",
                f"详情：{event['detail_url']}",
            ]
        )
        lines.extend(
            [
                "BEGIN:VEVENT",
                f"UID:{event['id']}@codex.local",
                f"DTSTAMP:{stamp}",
                format_ics_dt(event["date"], event.get("time")),
                f"SUMMARY:{escape_ics_text(title)}",
                f"DESCRIPTION:{escape_ics_text(description)}",
                f"LOCATION:{escape_ics_text(event['venue'])}",
                f"URL:{event['detail_url']}",
                "END:VEVENT",
            ]
        )
    lines.append("END:VCALENDAR")
    return "\r\n".join(lines) + "\r\n"


def build_summary_markdown(payload: dict[str, Any]) -> str:
    lines = [
        f"# {APP_TITLE}",
        "",
        f"- 更新时间：{payload['generated_at_label']}",
        f"- 总剧目：{payload['stats']['show_count']}",
        f"- 总场次：{payload['stats']['event_count']}",
        f"- 本次变化：{payload['stats']['recent_change_count']}",
        f"- 发生变化的剧目：{payload['stats']['changed_show_count']}",
        "",
        "## 本次变化摘要",
        "",
    ]

    current_changes = [
        change
        for change in payload["changes"]
        if change.get("detected_at") == payload["generated_at"]
    ]
    if not current_changes:
        lines.append("- 本次同步没有发现新的排期或票务变化。")
    else:
        for change in current_changes[:12]:
            lines.append(f"- [{change['label']}] {change['show_short_title']}：{change['summary']}")

    lines.extend(
        [
            "",
            "## 官方来源",
            "",
            "- 国家大剧院戏剧检索：https://www.chncpa.org/searchall/?typey=41&typec=",
            "- 国家大剧院音乐剧检索：https://www.chncpa.org/searchall/?typey=191&typec=",
            "- 北京人艺演出页：https://www.bjry.com/#/performance/index",
        ]
    )
    return "\n".join(lines) + "\n"


def build_manifest() -> str:
    payload = {
        "name": APP_TITLE,
        "short_name": "观剧决策台",
        "description": APP_DESCRIPTION,
        "start_url": "./index.html#/calendar",
        "scope": "./",
        "display": "standalone",
        "background_color": "#f5e8d2",
        "theme_color": "#5c1424",
        "lang": "zh-CN",
        "icons": [
            {
                "src": "./icon.svg",
                "sizes": "512x512",
                "type": "image/svg+xml",
                "purpose": "any",
            },
            {
                "src": "./icon-maskable.svg",
                "sizes": "512x512",
                "type": "image/svg+xml",
                "purpose": "maskable",
            },
        ],
    }
    return json.dumps(payload, ensure_ascii=False, indent=2) + "\n"


def build_service_worker(version: str) -> str:
    shell_assets = [
        "./",
        "./index.html",
        "./shows.json",
        "./styles.css",
        "./app.js",
        "./manifest.webmanifest",
        "./icon.svg",
        "./icon-maskable.svg",
        "./beijing_theatre_calendar.ics",
    ]
    template = """const CACHE_NAME = "__CACHE_NAME__";
const APP_SHELL = __APP_SHELL__;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith("beijing-theatre-pwa-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    cache.put(request, response.clone());
    return response;
  } catch (error) {
    return (await cache.match(request)) || cache.match(fallbackUrl);
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  const networkPromise = fetch(request)
    .then((response) => {
      cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached);
  return cached || networkPromise;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, "./index.html"));
    return;
  }

  if (url.pathname.endsWith("/shows.json") || url.pathname.endsWith("/index.html")) {
    event.respondWith(networkFirst(request, "./index.html"));
    return;
  }

  event.respondWith(staleWhileRevalidate(request));
});
"""
    return (
        template.replace("__CACHE_NAME__", f"beijing-theatre-pwa-{version}")
        .replace("__APP_SHELL__", json.dumps(shell_assets, ensure_ascii=False))
        + "\n"
    )


ICON_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <defs>
    <linearGradient id="bg" x1="84" y1="64" x2="436" y2="452" gradientUnits="userSpaceOnUse">
      <stop stop-color="#6D1227"/>
      <stop offset="1" stop-color="#2B0D16"/>
    </linearGradient>
    <linearGradient id="gold" x1="124" y1="104" x2="390" y2="412" gradientUnits="userSpaceOnUse">
      <stop stop-color="#F5DFC0"/>
      <stop offset="1" stop-color="#D9A25F"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="116" fill="url(#bg)"/>
  <path d="M124 102C124 89.8 133.8 80 146 80H366C378.2 80 388 89.8 388 102V414C388 426.2 378.2 436 366 436H146C133.8 436 124 426.2 124 414V102Z" fill="rgba(255,255,255,0.08)"/>
  <path d="M164 104H228V420C180 402 152 358 152 304V124C152 112.954 160.954 104 172 104H164Z" fill="url(#gold)"/>
  <path d="M348 104H284V420C332 402 360 358 360 304V124C360 112.954 351.046 104 340 104H348Z" fill="url(#gold)"/>
  <path d="M232 104H280V432H232V104Z" fill="#F3E7D7"/>
  <path d="M196 134C215.882 134 232 150.118 232 170V226C232 248.091 214.091 266 192 266H164V166C164 148.327 178.327 134 196 134Z" fill="#8D1B33"/>
  <path d="M316 134C296.118 134 280 150.118 280 170V226C280 248.091 297.909 266 320 266H348V166C348 148.327 333.673 134 316 134Z" fill="#8D1B33"/>
  <path d="M176 302H336C336 342.869 302.869 376 262 376H250C209.131 376 176 342.869 176 302Z" fill="#F5DFC0"/>
  <circle cx="256" cy="300" r="28" fill="#6D1227"/>
</svg>
"""


ICON_MASKABLE_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <rect width="512" height="512" rx="164" fill="#5C1424"/>
  <circle cx="256" cy="256" r="176" fill="#E8C291"/>
  <path d="M184 146H240V362C206.667 350 176 318.667 176 272V154C176 149.582 179.582 146 184 146Z" fill="#7B1530"/>
  <path d="M328 146H272V362C305.333 350 336 318.667 336 272V154C336 149.582 332.418 146 328 146Z" fill="#7B1530"/>
  <path d="M244 146H268V374H244V146Z" fill="#FFF8F1"/>
  <path d="M200 286H312C312 317.48 286.48 343 255 343H257C225.52 343 200 317.48 200 286Z" fill="#FFF0DC"/>
  <circle cx="256" cy="286" r="20" fill="#5C1424"/>
</svg>
"""


def build_html() -> str:
    return """<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#5c1424">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <meta name="description" content="Beijing Theatre Planner">
  <title>Beijing Theatre Planner</title>
  <link rel="manifest" href="./manifest.webmanifest">
  <link rel="icon" href="./icon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="./styles.css">
</head>
<body>
  <div class="app-shell">
    <header class="topbar" id="topbar"></header>
    <main class="screen" id="screen"></main>
  </div>
  <nav class="bottom-nav" id="bottom-nav"></nav>
  <script src="./app.js"></script>
</body>
</html>
"""


def build_css() -> str:
    return """:root {
  --bg: #f5e8d2;
  --panel: rgba(255, 248, 238, 0.88);
  --panel-strong: rgba(255, 248, 238, 0.96);
  --ink: #251416;
  --muted: #6c5655;
  --accent: #7e1830;
  --accent-2: #d3a367;
  --accent-3: #132f40;
  --line: rgba(37, 20, 22, 0.1);
  --danger: #a93d2d;
  --shadow: 0 18px 52px rgba(60, 28, 24, 0.15);
  --radius-xl: 28px;
  --radius-lg: 22px;
  --safe-bottom: max(22px, env(safe-area-inset-bottom));
}

* { box-sizing: border-box; }

html {
  background:
    radial-gradient(circle at top left, rgba(211, 163, 103, 0.34), transparent 26%),
    radial-gradient(circle at top right, rgba(126, 24, 48, 0.14), transparent 20%),
    linear-gradient(180deg, #f8eeda 0%, #f3e4ca 42%, #ebd6b5 100%);
}

body {
  margin: 0;
  min-height: 100vh;
  color: var(--ink);
  font-family: "Source Han Sans SC", "PingFang SC", "Noto Sans SC", "Hiragino Sans GB", sans-serif;
  background: transparent;
}

button, input, select { font: inherit; }

.app-shell {
  width: min(100%, 480px);
  margin: 0 auto;
  min-height: 100vh;
  padding: 18px 16px calc(112px + var(--safe-bottom));
}

.topbar { display: grid; gap: 14px; margin-bottom: 18px; }

.hero {
  position: relative;
  overflow: hidden;
  padding: 22px 18px;
  border-radius: var(--radius-xl);
  background:
    radial-gradient(circle at top right, rgba(255,255,255,0.08), transparent 24%),
    linear-gradient(140deg, rgba(126, 24, 48, 0.98), rgba(42, 12, 20, 0.94));
  color: #fff4e7;
  box-shadow: var(--shadow);
}

.hero::after {
  content: "";
  position: absolute;
  right: -56px;
  bottom: -56px;
  width: 180px;
  height: 180px;
  border-radius: 999px;
  background: radial-gradient(circle, rgba(211, 163, 103, 0.35), transparent 70%);
}

.hero h1 { margin: 0; font-size: 30px; line-height: 1.06; letter-spacing: 0.03em; }
.hero p { margin: 10px 0 0; color: rgba(255, 244, 231, 0.84); line-height: 1.6; font-size: 14px; }

.hero-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
}

.hero-meta span, .hero-meta a {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 12px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  color: inherit;
  text-decoration: none;
  font-size: 12px;
  backdrop-filter: blur(8px);
}

.stats-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.stat-chip {
  padding: 14px 12px;
  border-radius: 20px;
  background: var(--panel);
  border: 1px solid rgba(255, 255, 255, 0.48);
  box-shadow: var(--shadow);
}

.stat-chip span { display: block; color: var(--muted); font-size: 11px; }
.stat-chip strong { display: block; margin-top: 6px; font-size: 24px; color: var(--accent); }

.screen { display: grid; gap: 16px; }

.panel {
  background: var(--panel);
  border-radius: var(--radius-lg);
  border: 1px solid rgba(255, 255, 255, 0.55);
  box-shadow: var(--shadow);
  padding: 16px;
}

.panel-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.panel-title h2 {
  margin: 0;
  font-size: 22px;
  line-height: 1.15;
  color: var(--accent-3);
}

.panel-title p {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.5;
}

.chips { display: flex; flex-wrap: wrap; gap: 8px; }

.chip {
  border: 1px solid var(--line);
  background: rgba(255,255,255,0.74);
  color: var(--ink);
  border-radius: 999px;
  padding: 9px 14px;
  cursor: pointer;
  transition: 140ms ease;
}

.chip.active {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff4e7;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.month-select {
  width: 100%;
  padding: 12px 14px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: rgba(255,255,255,0.82);
  color: var(--ink);
}

.weekday-row, .calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 6px;
}

.weekday-row {
  margin-bottom: 6px;
}

.weekday-row div {
  text-align: center;
  font-size: 11px;
  color: var(--muted);
  padding-bottom: 2px;
}

.day-button {
  position: relative;
  min-height: 68px;
  padding: 10px 6px 8px;
  border-radius: 18px;
  border: 1px solid rgba(37, 20, 22, 0.08);
  background: rgba(255,255,255,0.68);
  color: var(--ink);
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
}

.day-button.empty {
  border-style: dashed;
  background: rgba(255,255,255,0.25);
  cursor: default;
}

.day-button.selected {
  background: linear-gradient(180deg, rgba(126, 24, 48, 0.16), rgba(126, 24, 48, 0.08));
  border-color: rgba(126, 24, 48, 0.38);
  box-shadow: inset 0 0 0 1px rgba(126, 24, 48, 0.1);
}

.day-button.today {
  outline: 2px solid rgba(19, 47, 64, 0.18);
}

.day-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 700;
}

.day-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  border-radius: 999px;
  background: rgba(19, 47, 64, 0.08);
  color: var(--accent-3);
  font-size: 11px;
  padding: 0 6px;
}

.day-markers {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
  min-height: 10px;
}

.marker-dot, .marker-watch {
  width: 8px;
  height: 8px;
  border-radius: 999px;
}

.marker-dot {
  background: var(--danger);
  box-shadow: 0 0 0 4px rgba(169, 61, 45, 0.12);
}

.marker-watch {
  background: var(--accent-2);
  box-shadow: 0 0 0 4px rgba(211, 163, 103, 0.16);
}

.event-list, .show-list, .change-list, .detail-list {
  display: grid;
  gap: 12px;
}

.event-card, .show-card, .change-card, .performance-card {
  position: relative;
  overflow: hidden;
  display: grid;
  grid-template-columns: 78px minmax(0, 1fr);
  gap: 12px;
  padding: 12px;
  border-radius: 20px;
  background: var(--panel-strong);
  border: 1px solid rgba(37, 20, 22, 0.08);
}

.change-card, .performance-card {
  grid-template-columns: 1fr;
  gap: 10px;
}

.poster {
  width: 78px;
  height: 108px;
  border-radius: 14px;
  object-fit: cover;
  background: linear-gradient(180deg, #d7c3a0, #c09c65);
}

.eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin: 0 0 8px;
  color: var(--muted);
  font-size: 12px;
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  background: rgba(126, 24, 48, 0.08);
  color: var(--accent);
  font-size: 12px;
}

.pill.ticketing {
  background: rgba(19, 47, 64, 0.1);
  color: var(--accent-3);
}

.pill.new {
  background: rgba(169, 61, 45, 0.12);
  color: var(--danger);
}

.pill.unseen {
  background: rgba(211, 163, 103, 0.18);
  color: #8a520f;
}

.card-title {
  margin: 0;
  font-size: 18px;
  line-height: 1.3;
}

.subline {
  margin: 8px 0 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.55;
}

.meta-grid {
  display: grid;
  gap: 6px;
  margin-top: 10px;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.5;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}

.button, .link-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 42px;
  border-radius: 999px;
  padding: 0 16px;
  border: 1px solid transparent;
  text-decoration: none;
  cursor: pointer;
  transition: 140ms ease;
}

.button-primary, .link-primary {
  background: var(--accent-3);
  color: #fdf9f2;
}

.button-secondary, .link-secondary {
  background: rgba(19, 47, 64, 0.08);
  color: var(--accent-3);
  border-color: rgba(19, 47, 64, 0.1);
}

.button-watch {
  background: rgba(126, 24, 48, 0.08);
  color: var(--accent);
  border-color: rgba(126, 24, 48, 0.12);
}

.button-watch.active {
  background: var(--accent);
  color: #fff4e7;
  border-color: var(--accent);
}

.empty-state {
  padding: 22px 18px;
  border-radius: 18px;
  background: rgba(255,255,255,0.5);
  border: 1px dashed var(--line);
  color: var(--muted);
  line-height: 1.7;
  text-align: center;
}

.detail-hero {
  display: grid;
  grid-template-columns: 108px minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}

.detail-hero .poster {
  width: 108px;
  height: 144px;
}

.fact-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 16px;
}

.fact {
  padding: 12px;
  border-radius: 16px;
  background: rgba(255,255,255,0.72);
  border: 1px solid rgba(37, 20, 22, 0.06);
}

.fact span { display: block; color: var(--muted); font-size: 12px; }
.fact strong { display: block; margin-top: 6px; font-size: 16px; line-height: 1.4; }

.notes {
  display: grid;
  gap: 8px;
  margin: 0;
  padding-left: 18px;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.7;
}

.bottom-nav {
  position: fixed;
  left: 50%;
  bottom: 12px;
  transform: translateX(-50%);
  width: min(calc(100vw - 20px), 448px);
  padding: 10px;
  border-radius: 26px;
  background: rgba(30, 16, 19, 0.92);
  box-shadow: 0 18px 50px rgba(30, 16, 19, 0.28);
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  z-index: 10;
}

.bottom-nav button {
  position: relative;
  border: 0;
  border-radius: 18px;
  min-height: 58px;
  background: transparent;
  color: rgba(255, 244, 231, 0.72);
  cursor: pointer;
}

.bottom-nav button.active {
  background: linear-gradient(180deg, rgba(126, 24, 48, 0.92), rgba(69, 14, 27, 0.92));
  color: #fff4e7;
}

.nav-label {
  display: block;
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.03em;
}

.nav-caption {
  display: block;
  margin-top: 4px;
  font-size: 11px;
  opacity: 0.8;
}

.nav-badge {
  position: absolute;
  right: 10px;
  top: 8px;
  min-width: 18px;
  height: 18px;
  border-radius: 999px;
  padding: 0 5px;
  background: var(--accent-2);
  color: #37160e;
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

@media (max-width: 380px) {
  .stats-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .day-button { min-height: 60px; padding: 8px 4px 6px; }
  .event-card, .show-card { grid-template-columns: 72px minmax(0, 1fr); }
  .poster { width: 72px; height: 100px; }
}
"""


def build_app_js(payload: dict[str, Any]) -> str:
    template = """const BOOTSTRAP_PAYLOAD = __BOOTSTRAP_PAYLOAD__;
const STORAGE_KEY = "beijing-theatre-mobile-v1";
const today = new Date().toISOString().slice(0, 10);

let payload = BOOTSTRAP_PAYLOAD;
let appState = loadAppState();
const uiState = {
  source: "all",
  month: defaultMonth(),
  selectedDate: "",
};

function loadAppState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      watchlist_show_ids: Array.isArray(parsed.watchlist_show_ids) ? parsed.watchlist_show_ids : [],
      last_seen_generated_at: typeof parsed.last_seen_generated_at === "string" ? parsed.last_seen_generated_at : "",
    };
  } catch (error) {
    return { watchlist_show_ids: [], last_seen_generated_at: "" };
  }
}

function saveAppState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
}

function defaultMonth() {
  const currentMonth = (payload.generated_at || "").slice(0, 7);
  if (payload.months.includes(currentMonth)) return currentMonth;
  return payload.months[0] || "";
}

function parseRoute() {
  const hash = location.hash.replace(/^#/, "") || "/calendar";
  if (hash === "/" || hash === "/calendar") return { name: "calendar" };
  if (hash === "/watchlist") return { name: "watchlist" };
  if (hash === "/changes") return { name: "changes" };
  if (hash.startsWith("/shows/")) {
    return { name: "show", showId: decodeURIComponent(hash.replace("/shows/", "")) };
  }
  return { name: "calendar" };
}

function navigate(hash) {
  if (location.hash === hash) {
    renderApp();
    return;
  }
  location.hash = hash;
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMonthLabel(value) {
  const [year, month] = value.split("-");
  return `${year}年${Number(month)}月`;
}

function formatDateLabel(value) {
  const date = new Date(`${value}T00:00:00`);
  const weekday = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][date.getDay()];
  return `${Number(value.slice(5, 7))}月${Number(value.slice(8, 10))}日 ${weekday}`;
}

function formatDateTimeLabel(dateValue, timeValue) {
  return timeValue ? `${formatDateLabel(dateValue)} ${timeValue}` : `${formatDateLabel(dateValue)} 全天`;
}

function compareEvent(a, b) {
  return (a.time || "99:99").localeCompare(b.time || "99:99") || a.title.localeCompare(b.title);
}

function getShowsMap() {
  return new Map(payload.shows.map((show) => [show.id, show]));
}

function getChangesByShow() {
  return payload.changes.reduce((acc, change) => {
    if (!acc[change.show_id]) acc[change.show_id] = [];
    acc[change.show_id].push(change);
    return acc;
  }, {});
}

function watchlistSet() {
  return new Set(appState.watchlist_show_ids);
}

function isWatched(showId) {
  return watchlistSet().has(showId);
}

function toggleWatchlist(showId) {
  const current = watchlistSet();
  if (current.has(showId)) current.delete(showId);
  else current.add(showId);
  appState.watchlist_show_ids = Array.from(current);
  saveAppState();
  renderApp();
}

function unseenChangeCount() {
  const lastSeen = appState.last_seen_generated_at;
  if (!lastSeen) return payload.changes.length;
  return payload.changes.filter((change) => change.detected_at > lastSeen).length;
}

function markChangesSeen() {
  if (!payload.generated_at) return;
  if ((appState.last_seen_generated_at || "") >= payload.generated_at) return;
  appState.last_seen_generated_at = payload.generated_at;
  saveAppState();
}

function filteredCalendarEvents() {
  return payload.events.filter((event) => {
    if (uiState.source !== "all" && event.source_key !== uiState.source) return false;
    if (uiState.month && !event.date.startsWith(uiState.month)) return false;
    return true;
  });
}

function ensureSelectedDate() {
  const events = filteredCalendarEvents();
  const eventDates = Array.from(new Set(events.map((event) => event.date))).sort();
  if (uiState.selectedDate && eventDates.includes(uiState.selectedDate)) return;
  const preferredToday = eventDates.find((item) => item === today);
  uiState.selectedDate = preferredToday || eventDates[0] || (uiState.month ? `${uiState.month}-01` : today);
}

function eventCard(event) {
  const watched = isWatched(event.show_id);
  const title = event.short_title && event.short_title !== event.title
    ? `${escapeHtml(event.short_title)}<span class="subline" style="display:block;margin-top:6px;">${escapeHtml(event.title)}</span>`
    : escapeHtml(event.title);
  const castLine = event.cast_text ? `<p class="subline">${escapeHtml(event.cast_text)}</p>` : "";
  const newTag = event.is_new ? '<span class="pill new">本次新增</span>' : "";
  return `
    <article class="event-card">
      <img class="poster" src="${escapeHtml(event.poster_url || "")}" alt="">
      <div>
        <p class="eyebrow">
          <span class="pill">${escapeHtml(event.source)}</span>
          <span>${escapeHtml(formatDateTimeLabel(event.date, event.time))}</span>
          ${newTag}
        </p>
        <h3 class="card-title">${title}</h3>
        ${castLine}
        <div class="meta-grid">
          <div>剧场：${escapeHtml(event.venue || "以官网为准")}</div>
          <div>票价：${escapeHtml(event.price || "以官网为准")}</div>
          <div>状态：${escapeHtml(event.status || "以官网为准")}</div>
        </div>
        <div class="actions">
          <button class="button button-watch ${watched ? "active" : ""}" data-watch-toggle="${escapeHtml(event.show_id)}">${watched ? "已加入想看" : "加入想看"}</button>
          <button class="button button-secondary" data-open-show="${escapeHtml(event.show_id)}">剧目详情</button>
          <a class="link-button link-primary" href="${escapeHtml(event.booking_url)}" target="_blank" rel="noreferrer">购票入口</a>
        </div>
      </div>
    </article>
  `;
}

function showCard(show) {
  const watched = isWatched(show.id);
  const unseen = show.latest_change_at && (!appState.last_seen_generated_at || show.latest_change_at > appState.last_seen_generated_at);
  const changePill = show.latest_change_summary ? `<span class="pill ${unseen ? "unseen" : ""}">${unseen ? "有新变化" : "最近变化"}</span>` : "";
  const castLine = show.cast_text ? `<p class="subline">${escapeHtml(show.cast_text)}</p>` : "";
  const changeLine = show.latest_change_summary
    ? `<p class="subline">${escapeHtml(show.latest_change_summary)}</p>`
    : '<p class="subline">最近没有新的排期或票务变化。</p>';
  return `
    <article class="show-card">
      <img class="poster" src="${escapeHtml(show.poster_url || "")}" alt="">
      <div>
        <p class="eyebrow">
          <span class="pill">${escapeHtml(show.source)}</span>
          <span>${escapeHtml(show.next_event_label || "时间待定")}</span>
          ${changePill}
        </p>
        <h3 class="card-title">${escapeHtml(show.short_title || show.title)}</h3>
        ${castLine}
        <div class="meta-grid">
          <div>票价参考：${escapeHtml(show.price_summary || "以官网为准")}</div>
          <div>当前状态：${escapeHtml(show.status_summary || "以官网为准")}</div>
          <div>场次：${escapeHtml(String(show.event_count))} 场</div>
        </div>
        ${changeLine}
        <div class="actions">
          <button class="button button-watch ${watched ? "active" : ""}" data-watch-toggle="${escapeHtml(show.id)}">${watched ? "移出想看" : "加入想看"}</button>
          <button class="button button-secondary" data-open-show="${escapeHtml(show.id)}">剧目详情</button>
          <a class="link-button link-primary" href="${escapeHtml(show.booking_url)}" target="_blank" rel="noreferrer">去官方购票</a>
        </div>
      </div>
    </article>
  `;
}

function changeCard(change) {
  const watched = isWatched(change.show_id);
  const tag = change.type === "ticketing" ? "pill ticketing" : "pill";
  return `
    <article class="change-card">
      <div class="panel-title" style="margin-bottom:0;">
        <div>
          <p class="eyebrow" style="margin:0 0 6px;">
            <span class="${tag}">${escapeHtml(change.label)}</span>
            ${watched ? '<span class="pill unseen">想看中</span>' : ""}
          </p>
          <h3 class="card-title">${escapeHtml(change.show_short_title || change.show_title)}</h3>
        </div>
        <button class="button button-secondary" data-open-show="${escapeHtml(change.show_id)}">详情</button>
      </div>
      <p class="subline" style="margin-top:0;">${escapeHtml(change.summary)}</p>
      <div class="eyebrow" style="margin:0;">
        <span>${escapeHtml(change.show_source || "")}</span>
        <span>${escapeHtml(change.detected_at_label || "")}</span>
      </div>
    </article>
  `;
}

function performanceCard(event) {
  return `
    <article class="performance-card">
      <div>
        <p class="eyebrow" style="margin:0 0 8px;">
          <span class="pill">${escapeHtml(event.source)}</span>
          <span>${escapeHtml(formatDateTimeLabel(event.date, event.time))}</span>
        </p>
        <div class="meta-grid" style="margin-top:0;">
          <div>剧场：${escapeHtml(event.venue || "以官网为准")}</div>
          <div>票价：${escapeHtml(event.price || "以官网为准")}</div>
          <div>状态：${escapeHtml(event.status || "以官网为准")}</div>
        </div>
        <div class="actions">
          <a class="link-button link-primary" href="${escapeHtml(event.booking_url)}" target="_blank" rel="noreferrer">购票入口</a>
          <a class="link-button link-secondary" href="${escapeHtml(event.detail_url)}" target="_blank" rel="noreferrer">官方详情</a>
        </div>
      </div>
    </article>
  `;
}

function renderTopbar(route) {
  const stats = payload.stats || {};
  const heading = route.name === "calendar"
    ? { title: payload.app_title, description: payload.app_description }
    : route.name === "watchlist"
      ? { title: "我的想看", description: "把你关注的剧目放在一起，看最近排期和变化。" }
      : route.name === "changes"
        ? { title: "最近变化", description: "优先盯排期与票务变化，少做无谓刷票。" }
        : { title: "剧目详情", description: "从剧目整体视角做出手决策。" };

  document.getElementById("topbar").innerHTML = `
    <section class="hero">
      <h1>${escapeHtml(heading.title)}</h1>
      <p>${escapeHtml(heading.description)}</p>
      <div class="hero-meta">
        <span>更新于 ${escapeHtml(payload.generated_at_label || "-")}</span>
        <span>官方源：国家大剧院 / 北京人艺</span>
        <a href="./beijing_theatre_calendar.ics" target="_blank" rel="noreferrer">导出 ICS</a>
      </div>
    </section>
    <section class="stats-row">
      <div class="stat-chip"><span>剧目</span><strong>${escapeHtml(String(stats.show_count || 0))}</strong></div>
      <div class="stat-chip"><span>场次</span><strong>${escapeHtml(String(stats.event_count || 0))}</strong></div>
      <div class="stat-chip"><span>本次变化</span><strong>${escapeHtml(String(stats.recent_change_count || 0))}</strong></div>
      <div class="stat-chip"><span>想看</span><strong>${escapeHtml(String(appState.watchlist_show_ids.length))}</strong></div>
    </section>
  `;
}

function renderBottomNav(route) {
  const badge = unseenChangeCount();
  document.getElementById("bottom-nav").innerHTML = `
    <button class="${route.name === "calendar" ? "active" : ""}" data-route-target="#/calendar">
      <span class="nav-label">月历</span>
      <span class="nav-caption">发现剧目</span>
    </button>
    <button class="${route.name === "watchlist" ? "active" : ""}" data-route-target="#/watchlist">
      <span class="nav-label">想看</span>
      <span class="nav-caption">我的剧单</span>
    </button>
    <button class="${route.name === "changes" ? "active" : ""}" data-route-target="#/changes">
      ${badge ? `<span class="nav-badge">${escapeHtml(String(badge))}</span>` : ""}
      <span class="nav-label">变化</span>
      <span class="nav-caption">盯排期票务</span>
    </button>
  `;
}

function renderCalendarScreen() {
  ensureSelectedDate();
  const events = filteredCalendarEvents();
  const eventsByDate = events.reduce((acc, event) => {
    if (!acc[event.date]) acc[event.date] = [];
    acc[event.date].push(event);
    return acc;
  }, {});
  const [year, month] = uiState.month.split("-").map(Number);
  const firstDay = new Date(year, month - 1, 1);
  const dayOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month, 0).getDate();
  const watchlist = watchlistSet();

  let dayButtons = "";
  for (let index = 0; index < dayOffset; index += 1) {
    dayButtons += '<button class="day-button empty" type="button" disabled aria-hidden="true"></button>';
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateKey = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const dayEvents = (eventsByDate[dateKey] || []).sort(compareEvent);
    const selected = uiState.selectedDate === dateKey;
    const todayClass = dateKey === today ? " today" : "";
    const selectedClass = selected ? " selected" : "";
    const newMarker = dayEvents.some((item) => item.is_new) ? '<span class="marker-dot"></span>' : "";
    const watchMarker = dayEvents.some((item) => watchlist.has(item.show_id)) ? '<span class="marker-watch"></span>' : "";
    dayButtons += `
      <button class="day-button${todayClass}${selectedClass}" type="button" data-select-date="${dateKey}">
        <div class="day-top">
          <span>${day}</span>
          ${dayEvents.length ? `<span class="day-count">${dayEvents.length}</span>` : ""}
        </div>
        <div class="day-markers">${newMarker}${watchMarker}</div>
      </button>
    `;
  }

  const selectedEvents = (eventsByDate[uiState.selectedDate] || []).sort(compareEvent);
  const selectedCards = selectedEvents.length
    ? selectedEvents.map(eventCard).join("")
    : '<div class="empty-state">这一天暂时没有符合筛选条件的演出。</div>';

  document.getElementById("screen").innerHTML = `
    <section class="panel">
      <div class="panel-title">
        <div>
          <h2>完整月历</h2>
          <p>先在月历里发现剧目，再点开详情决定要不要加入想看。</p>
        </div>
      </div>
      <div class="chips">
        ${payload.sources.map((source) => `
          <button class="chip ${uiState.source === source.key ? "active" : ""}" type="button" data-source="${escapeHtml(source.key)}">${escapeHtml(source.label)}</button>
        `).join("")}
      </div>
      <div class="toolbar" style="margin-top:14px;">
        <select class="month-select" id="month-select">
          ${payload.months.map((monthItem) => `
            <option value="${escapeHtml(monthItem)}" ${monthItem === uiState.month ? "selected" : ""}>${escapeHtml(formatMonthLabel(monthItem))}</option>
          `).join("")}
        </select>
      </div>
      <div class="weekday-row"><div>一</div><div>二</div><div>三</div><div>四</div><div>五</div><div>六</div><div>日</div></div>
      <div class="calendar-grid">${dayButtons}</div>
    </section>

    <section class="panel">
      <div class="panel-title">
        <div>
          <h2>${escapeHtml(formatDateLabel(uiState.selectedDate))}</h2>
          <p>${selectedEvents.length ? `这一天有 ${selectedEvents.length} 场演出。` : "这一天暂无排期。"}</p>
        </div>
      </div>
      <div class="event-list">${selectedCards}</div>
    </section>

    <section class="panel">
      <div class="panel-title">
        <div>
          <h2>说明</h2>
          <p>红点表示本次同步发现了新增场次，金点表示这一天包含你已经标记想看的剧目。</p>
        </div>
      </div>
      <ul class="notes">${payload.notes.map((note) => `<li>${escapeHtml(note)}</li>`).join("")}</ul>
    </section>
  `;
}

function renderWatchlistScreen() {
  const showsMap = getShowsMap();
  const watchedShows = appState.watchlist_show_ids
    .map((id) => showsMap.get(id))
    .filter(Boolean)
    .sort((a, b) => {
      const aUnseen = a.latest_change_at && (!appState.last_seen_generated_at || a.latest_change_at > appState.last_seen_generated_at) ? 1 : 0;
      const bUnseen = b.latest_change_at && (!appState.last_seen_generated_at || b.latest_change_at > appState.last_seen_generated_at) ? 1 : 0;
      return bUnseen - aUnseen || a.next_event_at.localeCompare(b.next_event_at);
    });

  const missingCount = appState.watchlist_show_ids.filter((id) => !showsMap.has(id)).length;
  const content = watchedShows.length
    ? watchedShows.map(showCard).join("")
    : '<div class="empty-state">你还没有加入任何想看。先去月历里点开感兴趣的剧目，再把它放进想看。</div>';

  document.getElementById("screen").innerHTML = `
    <section class="panel">
      <div class="panel-title">
        <div>
          <h2>我的想看</h2>
          <p>把你在意的剧目放在一起，优先看下一场和最近变化。</p>
        </div>
      </div>
      ${missingCount ? `<div class="empty-state" style="margin-bottom:12px;">有 ${missingCount} 部旧剧目已经不在当前排期里，等以后上新时它们会重新出现。</div>` : ""}
      <div class="show-list">${content}</div>
    </section>
  `;
}

function renderChangesScreen() {
  const sortedChanges = [...payload.changes].sort((a, b) => {
    const aWatched = isWatched(a.show_id) ? 1 : 0;
    const bWatched = isWatched(b.show_id) ? 1 : 0;
    return bWatched - aWatched || (b.detected_at || "").localeCompare(a.detected_at || "");
  });
  const content = sortedChanges.length
    ? sortedChanges.map(changeCard).join("")
    : '<div class="empty-state">目前还没有记录到新的排期或票务变化。</div>';

  document.getElementById("screen").innerHTML = `
    <section class="panel">
      <div class="panel-title">
        <div>
          <h2>最近变化</h2>
          <p>优先显示你想看的剧目。如果只是想少纠结，这一页就是你每天最该打开的地方。</p>
        </div>
      </div>
      <div class="change-list">${content}</div>
    </section>
  `;

  markChangesSeen();
  renderBottomNav({ name: "changes" });
}

function renderShowDetail(showId) {
  const showsMap = getShowsMap();
  const show = showsMap.get(showId);
  if (!show) {
    document.getElementById("screen").innerHTML = `
      <section class="panel">
        <div class="empty-state">当前数据里已经找不到这个剧目了。它可能已经下线，也可能需要下一次同步后再出现。</div>
        <div class="actions"><button class="button button-secondary" data-route-target="#/calendar">返回月历</button></div>
      </section>
    `;
    return;
  }

  const watched = isWatched(show.id);
  const changesByShow = getChangesByShow();
  const performances = payload.events.filter((event) => event.show_id === show.id).sort(compareEvent);
  const showChanges = (changesByShow[show.id] || []).sort((a, b) => (b.detected_at || "").localeCompare(a.detected_at || ""));

  document.getElementById("screen").innerHTML = `
    <section class="panel">
      <div class="actions" style="margin-top:0; margin-bottom:12px;">
        <button class="button button-secondary" data-route-target="#/calendar">返回月历</button>
        <button class="button button-watch ${watched ? "active" : ""}" data-watch-toggle="${escapeHtml(show.id)}">${watched ? "已加入想看" : "加入想看"}</button>
      </div>
      <div class="detail-hero">
        <img class="poster" src="${escapeHtml(show.poster_url || "")}" alt="">
        <div>
          <p class="eyebrow"><span class="pill">${escapeHtml(show.source)}</span><span class="pill">${escapeHtml(show.genre)}</span></p>
          <h2 class="card-title" style="font-size:24px;">${escapeHtml(show.short_title || show.title)}</h2>
          <p class="subline">${escapeHtml(show.title)}</p>
          ${show.cast_text ? `<p class="subline">卡司 / 主创：${escapeHtml(show.cast_text)}</p>` : '<p class="subline">卡司信息暂未自动提取到，后续以官方详情页为准。</p>'}
        </div>
      </div>
      <div class="fact-grid">
        <div class="fact"><span>下一场</span><strong>${escapeHtml(show.next_event_label || "待定")}</strong></div>
        <div class="fact"><span>票价参考</span><strong>${escapeHtml(show.price_summary || "以官网为准")}</strong></div>
        <div class="fact"><span>当前状态</span><strong>${escapeHtml(show.status_summary || "以官网为准")}</strong></div>
        <div class="fact"><span>场次</span><strong>${escapeHtml(String(show.event_count))} 场</strong></div>
      </div>
      <div class="actions">
        <a class="link-button link-primary" href="${escapeHtml(show.booking_url)}" target="_blank" rel="noreferrer">官方购票入口</a>
        <a class="link-button link-secondary" href="${escapeHtml(show.detail_url)}" target="_blank" rel="noreferrer">官方详情页</a>
      </div>
    </section>
    <section class="panel">
      <div class="panel-title"><div><h2>最近变化</h2><p>这里只追踪排期和票务变化，方便你判断要不要尽快出手。</p></div></div>
      <div class="change-list">${showChanges.length ? showChanges.slice(0, 6).map(changeCard).join("") : '<div class="empty-state">这个剧目最近还没有记录到新的排期或票务变化。</div>'}</div>
    </section>
    <section class="panel">
      <div class="panel-title"><div><h2>全部场次</h2><p>先看完整排期，再决定是否加入想看或直接去官方出手。</p></div></div>
      <div class="detail-list">${performances.map(performanceCard).join("")}</div>
    </section>
  `;
}

function bindInteractions() {
  document.querySelectorAll("[data-route-target]").forEach((button) => {
    button.onclick = () => navigate(button.getAttribute("data-route-target"));
  });
  document.querySelectorAll("[data-open-show]").forEach((button) => {
    button.onclick = () => navigate(`#/shows/${encodeURIComponent(button.getAttribute("data-open-show"))}`);
  });
  document.querySelectorAll("[data-watch-toggle]").forEach((button) => {
    button.onclick = () => toggleWatchlist(button.getAttribute("data-watch-toggle"));
  });
  document.querySelectorAll("[data-source]").forEach((button) => {
    button.onclick = () => {
      uiState.source = button.getAttribute("data-source");
      uiState.selectedDate = "";
      renderApp();
    };
  });
  const monthSelect = document.getElementById("month-select");
  if (monthSelect) {
    monthSelect.onchange = (event) => {
      uiState.month = event.target.value;
      uiState.selectedDate = "";
      renderApp();
    };
  }
  document.querySelectorAll("[data-select-date]").forEach((button) => {
    button.onclick = () => {
      uiState.selectedDate = button.getAttribute("data-select-date");
      renderApp();
    };
  });
}

function renderApp() {
  const route = parseRoute();
  renderTopbar(route);
  renderBottomNav(route);
  if (route.name === "calendar") renderCalendarScreen();
  else if (route.name === "watchlist") renderWatchlistScreen();
  else if (route.name === "changes") renderChangesScreen();
  else renderShowDetail(route.showId);
  bindInteractions();
}

async function refreshPayloadFromNetwork() {
  try {
    const response = await fetch("./shows.json", { cache: "no-store" });
    if (!response.ok) return;
    payload = await response.json();
    if (!payload.months.includes(uiState.month)) {
      uiState.month = defaultMonth();
      uiState.selectedDate = "";
    }
    renderApp();
  } catch (error) {
    // Keep the bootstrapped payload when offline.
  }
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

window.addEventListener("hashchange", renderApp);
window.addEventListener("load", () => {
  if (!location.hash) navigate("#/calendar");
  else renderApp();
  registerServiceWorker();
  refreshPayloadFromNetwork();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    refreshPayloadFromNetwork();
  }
});
"""
    return template.replace("__BOOTSTRAP_PAYLOAD__", json.dumps(payload, ensure_ascii=False))


def main() -> None:
    parser = argparse.ArgumentParser(description="Update the mobile Beijing theatre planner outputs.")
    parser.add_argument("--today", help="Override the current date in YYYY-MM-DD format.")
    args = parser.parse_args()

    today_value = datetime.now(TZ).date()
    if args.today:
        today_value = datetime.strptime(args.today, "%Y-%m-%d").date()

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    previous_payload = load_previous_payload()
    known_event_ids = previous_event_ids(previous_payload)

    events = fetch_ncpa_products(today_value) + fetch_bjry_products(today_value)
    events.sort(key=sort_key)
    enrich_events(events)
    mark_new_items(events, known_event_ids)

    generated_at = datetime.now(TZ).replace(second=0, microsecond=0)
    current_changes = build_current_changes(events, previous_payload, generated_at)
    changes = merge_change_history(previous_payload, current_changes)
    shows = build_shows(events, changes)
    payload = build_payload(
        events=events,
        shows=shows,
        changes=changes,
        current_changes=current_changes,
        generated_at=generated_at,
    )

    OUTPUT_JSON.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    OUTPUT_HTML.write_text(build_html(), encoding="utf-8")
    OUTPUT_ICS.write_text(build_ics(events, generated_at), encoding="utf-8", newline="")
    OUTPUT_SUMMARY.write_text(build_summary_markdown(payload), encoding="utf-8")
    OUTPUT_CSS.write_text(build_css(), encoding="utf-8")
    OUTPUT_APP_JS.write_text(build_app_js(payload), encoding="utf-8")
    OUTPUT_MANIFEST.write_text(build_manifest(), encoding="utf-8")
    OUTPUT_SW.write_text(build_service_worker(generated_at.strftime("%Y%m%d%H%M")), encoding="utf-8")
    OUTPUT_ICON.write_text(ICON_SVG, encoding="utf-8")
    OUTPUT_ICON_MASKABLE.write_text(ICON_MASKABLE_SVG, encoding="utf-8")
    OUTPUT_NOJEKYLL.write_text("", encoding="utf-8")

    print(f"Updated {len(events)} events across {len(shows)} shows.")
    print(f"HTML: {OUTPUT_HTML}")
    print(f"ICS: {OUTPUT_ICS}")
    print(f"JSON: {OUTPUT_JSON}")


if __name__ == "__main__":
    main()
