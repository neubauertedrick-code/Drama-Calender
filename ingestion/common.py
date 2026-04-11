from __future__ import annotations

import hashlib
import html
import json
import re
import subprocess
from collections import defaultdict
from datetime import datetime, time, timedelta, timezone
from typing import Any, TypedDict
from urllib.parse import urljoin
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


APP_TITLE = "北京演出日历 / Beijing Performance Calendar"
APP_DESCRIPTION = "替你收拢北京的演出、票价和变化，默认简洁高效，不过度催促。"
NOTES = [
    "优先整合最省时间的官方场次、票务入口和高价值情报信号，后续持续扩展来源。",
    "主场次、平台票务、补充信号和人工观察项分层展示，不把所有噪音都推到首页。",
    "系统帮助你继续观察，不制造 FOMO；票务状态与临时变化请以下方链接和实时页面为准。",
]
SOURCE_OPTIONS = [
    {"key": "all", "label": "全部来源"},
]
CHANGE_HISTORY_LIMIT = 180

BEIJING_CITY = "北京"

CONNECTOR_KIND_VENUE = "venue_connector"
CONNECTOR_KIND_PLATFORM = "platform_connector"

SOURCE_TYPE_OFFICIAL_OPEN = "official_open"
SOURCE_TYPE_OFFICIAL_CLOSED = "official_closed"
SOURCE_TYPE_TICKETING_PLATFORM = "ticketing_platform"
SOURCE_TYPE_SOCIAL_SIGNAL = "social_signal"

SIGNAL_MATCH_STATUS_MATCHED = "matched"
SIGNAL_MATCH_STATUS_UNMATCHED = "unmatched"

BEIJING_DISTRICT_RULES = (
    ("国家大剧院", "西城区"),
    ("天桥艺术中心", "西城区"),
    ("首都剧场", "东城区"),
    ("北京国际戏剧中心", "东城区"),
    ("曹禺剧场", "东城区"),
    ("人艺实验剧场", "东城区"),
    ("隆福剧场", "东城区"),
    ("保利剧院", "东城区"),
    ("北京展览馆", "西城区"),
    ("北京音乐厅", "西城区"),
    ("梅兰芳大剧院", "西城区"),
    ("中央歌剧院", "东城区"),
    ("国图艺术中心", "海淀区"),
    ("中山公园音乐堂", "东城区"),
)

CATEGORY_RULES = (
    ("音乐剧", "音乐剧"),
    ("话剧", "戏剧"),
    ("戏剧", "戏剧"),
    ("舞剧", "舞蹈"),
    ("舞蹈", "舞蹈"),
    ("芭蕾", "舞蹈"),
    ("交响", "音乐会"),
    ("音乐会", "音乐会"),
    ("演唱会", "音乐现场"),
    ("live", "音乐现场"),
    ("京剧", "戏曲曲艺"),
    ("戏曲", "戏曲曲艺"),
    ("相声", "戏曲曲艺"),
    ("曲艺", "戏曲曲艺"),
    ("儿童", "儿童亲子"),
    ("亲子", "儿童亲子"),
    ("展览", "展览活动"),
    ("艺术展", "展览活动"),
)

try:
    TZ = ZoneInfo("Asia/Shanghai")
except ZoneInfoNotFoundError:
    TZ = timezone(timedelta(hours=8))

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/123.0.0.0 Safari/537.36"
)


class FetchedTicketTier(TypedDict, total=False):
    label: str
    price: int | None
    price_text: str
    status: str


class FetchedTicketOffer(TypedDict, total=False):
    id: str
    event_id: str
    show_id: str
    source_key: str
    connector_key: str
    connector_kind: str
    platform_key: str
    platform_name: str
    booking_url: str
    seat_map_url: str
    price_summary: str
    price_min: int | None
    price_max: int | None
    status: str
    ticket_tiers: list[FetchedTicketTier]
    captured_at: str | None
    raw_payload: dict[str, Any]


class FetchedEvent(TypedDict, total=False):
    id: str
    show_id: str
    title: str
    genre: str
    category: str
    source: str
    source_key: str
    connector_key: str
    connector_kind: str
    venue: str
    venue_name: str
    district: str
    city: str
    date: str
    time: str | None
    time_label: str
    status: str
    price: str
    booking_url: str
    detail_url: str
    poster_url: str
    description: str
    raw_time_desc: str
    source_reference: str
    ticket_offers: list[FetchedTicketOffer]


class FetchedSignal(TypedDict, total=False):
    id: str
    show_id: str | None
    source_type: str
    source_name: str
    channel: str
    title: str
    summary: str
    url: str
    captured_at: str
    published_at: str | None
    credibility_level: str
    match_status: str
    raw_payload: dict[str, Any]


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


def fetch_with_playwright(
    url: str,
    *,
    wait_until: str = "networkidle",
    timeout_ms: int = 30_000,
) -> str:
    try:
        from playwright.sync_api import sync_playwright
    except ImportError as exc:
        raise RuntimeError("Playwright is not installed. Install backend requirements to enable browser fallback.") from exc

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        page = browser.new_page()
        page.goto(url, wait_until=wait_until, timeout=timeout_ms)
        content = page.content()
        browser.close()
        return content


def strip_tags(value: str) -> str:
    return re.sub(r"<[^>]+>", "", value).strip()


def clean_spaces(value: str) -> str:
    value = html.unescape(value or "")
    return re.sub(r"\s+", " ", value).strip()


def normalize_url(url: str) -> str:
    if not url:
        return ""
    if url.startswith("//"):
        return f"https:{url}"
    return url


def join_url(base_url: str, value: str) -> str:
    return normalize_url(urljoin(base_url, value))


def normalize_compare_text(value: str | None) -> str:
    if not value:
        return ""
    return re.sub(r"\s+", "", value).strip().lower()


def normalize_match_text(value: str | None) -> str:
    if not value:
        return ""
    value = clean_spaces(value).lower()
    value = re.sub(r"[“”\"'《》【】\[\]（）()、，。！？?：:·\-_/\s]", "", value)
    return value


def make_stable_id(prefix: str, *parts: str) -> str:
    digest_source = "|".join(clean_spaces(part or "") for part in parts)
    digest = hashlib.sha1(digest_source.encode("utf-8")).hexdigest()[:16]
    return f"{prefix}-{digest}"


def parse_date(value: str) -> str:
    normalized = clean_spaces(value).replace(".", "-").replace("/", "-")
    for fmt in ("%Y-%m-%d", "%Y-%m-%d %H:%M:%S"):
        try:
            return datetime.strptime(normalized, fmt).date().isoformat()
        except ValueError:
            continue
    raise ValueError(f"Unsupported date value: {value}")


def parse_time_from_text(text: str | None) -> str | None:
    if not text:
        return None
    match = re.search(r"(\d{1,2})[:：](\d{2})", text)
    if not match:
        return None
    hours = int(match.group(1))
    minutes = int(match.group(2))
    lowered = clean_spaces(text)
    if any(marker in lowered for marker in ("下午", "晚上", "晚间", "傍晚")) and hours < 12:
        hours += 12
    if "中午" in lowered and hours < 11:
        hours += 12
    return f"{hours:02d}:{minutes:02d}"


def parse_signal_datetime(value: str | None) -> str | None:
    if not value:
        return None
    text = clean_spaces(value).replace("/", "-").replace(".", "-")
    match = re.search(r"(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2}:\d{2}|\d{2}:\d{2}))?", text)
    if not match:
        return None
    date_part = match.group(1)
    time_part = match.group(2) or "00:00:00"
    if len(time_part) == 5:
        time_part += ":00"
    return datetime.fromisoformat(f"{date_part}T{time_part}").replace(tzinfo=TZ).isoformat()


def infer_beijing_district(venue_name: str | None) -> str:
    cleaned = clean_spaces(venue_name or "")
    if not cleaned:
        return ""
    for needle, district in BEIJING_DISTRICT_RULES:
        if needle in cleaned:
            return district
    return ""


def infer_district_for_city(venue_name: str | None, city: str | None) -> str:
    normalized_city = clean_spaces(city or "")
    if normalized_city != BEIJING_CITY:
        return ""
    return infer_beijing_district(venue_name)


def normalize_category(value: str | None, *, title: str = "", description: str = "") -> str:
    cleaned = clean_spaces(value or "")
    probe = clean_spaces(" ".join(item for item in [cleaned, title, description] if item)).lower()
    for needle, category in CATEGORY_RULES:
        if needle.lower() in probe:
            return category
    return cleaned or "综合演出"


def sort_key(event: dict[str, Any]) -> tuple[str, str, str]:
    return event["date"], event.get("time") or "99:99", event["title"]


def signal_sort_key(signal: dict[str, Any]) -> tuple[str, str, str]:
    published_at = signal.get("published_at") or ""
    captured_at = signal.get("captured_at") or ""
    title = signal.get("title") or ""
    return published_at, captured_at, title


def previous_event_ids(previous_payload: dict[str, Any] | None) -> set[str]:
    if not previous_payload:
        return set()
    return {event.get("id", "") for event in previous_payload.get("events", []) if event.get("id")}


def to_event_iso(value_date: str, value_time: str | None) -> str:
    dt_time = time.fromisoformat(value_time) if value_time else time(23, 59)
    event_date = datetime.strptime(value_date, "%Y-%m-%d").date()
    return datetime.combine(event_date, dt_time, tzinfo=TZ).isoformat()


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
        prefix = clean_spaces(title.split("《", 1)[0].strip(" ：:"))
        if prefix:
            prefix = re.sub(r"(话剧|音乐剧|舞台剧|儿童剧|原创音乐剧)\s*$", "", prefix).strip(" ：:;；")
            return clean_spaces(prefix)
    return ""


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
            return f"{unique_numbers[0]}元"
        return f"{unique_numbers[0]} - {unique_numbers[-1]}元"
    cleaned = [clean_spaces(value) for value in values if clean_spaces(value)]
    if cleaned:
        return cleaned[0]
    return "以票务平台为准"


def summarize_status(events: list[dict[str, Any]]) -> str:
    for event in sorted(events, key=sort_key):
        status = clean_spaces(event.get("status") or "")
        if status:
            return status
    return "以票务平台为准"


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


def event_slot_key(event: dict[str, Any]) -> str:
    return "|".join(
        [
            event["date"],
            event.get("time") or "all-day",
            normalize_compare_text(event.get("venue_name") or event.get("venue")),
        ]
    )


def event_schedule_signature(events: list[dict[str, Any]]) -> dict[str, tuple[str, ...]]:
    grouped: dict[str, list[str]] = defaultdict(list)
    for event in events:
        venue_key = normalize_compare_text(event.get("venue_name") or event.get("venue"))
        grouped[event["date"]].append(f"{event.get('time') or 'all-day'}@{venue_key}")
    return {day: tuple(sorted(items)) for day, items in grouped.items()}


def text_excerpt(value: str, *, max_length: int = 160) -> str:
    cleaned = clean_spaces(strip_tags(value))
    if len(cleaned) <= max_length:
        return cleaned
    return cleaned[: max_length - 3].rstrip() + "..."


def parse_ticket_tiers(price_summary: str, status: str = "") -> list[FetchedTicketTier]:
    summary = clean_spaces(price_summary)
    if not summary:
        return []
    tiers: list[FetchedTicketTier] = []
    for piece in re.split(r"\s*/\s*|[、；;]", summary):
        cleaned = clean_spaces(piece)
        if not cleaned:
            continue
        numbers = extract_price_numbers(cleaned)
        tiers.append(
            {
                "label": cleaned,
                "price": numbers[0] if numbers else None,
                "price_text": cleaned,
                "status": status,
            }
        )
    return tiers


def build_default_ticket_offer(event: dict[str, Any]) -> FetchedTicketOffer:
    price_summary = clean_spaces(event.get("price") or "")
    status = clean_spaces(event.get("status") or "")
    prices = extract_price_numbers(price_summary)
    event_id = event.get("canonical_event_id") or event.get("id") or ""
    show_id = event.get("canonical_show_id") or event.get("show_id") or ""
    platform_key = clean_spaces(event.get("platform_key") or f"{event.get('source_key') or 'official'}-official")
    platform_name = clean_spaces(event.get("platform_name") or f"{event.get('source') or '官方'}票务")
    return {
        "id": make_stable_id("ticket", event_id, platform_key, event.get("booking_url") or price_summary),
        "event_id": event_id,
        "show_id": show_id,
        "source_key": event.get("source_key") or "",
        "connector_key": event.get("connector_key") or "",
        "connector_kind": event.get("connector_kind") or CONNECTOR_KIND_VENUE,
        "platform_key": platform_key,
        "platform_name": platform_name,
        "booking_url": clean_spaces(event.get("booking_url") or ""),
        "seat_map_url": clean_spaces(event.get("seat_map_url") or ""),
        "price_summary": price_summary,
        "price_min": min(prices) if prices else None,
        "price_max": max(prices) if prices else None,
        "status": status,
        "ticket_tiers": parse_ticket_tiers(price_summary, status),
        "captured_at": None,
        "raw_payload": {},
    }


def summarize_ticket_offer_status(offers: list[dict[str, Any]], *, fallback: str = "") -> str:
    statuses = dedupe_preserve_order([offer.get("status") or "" for offer in offers])
    if statuses:
        if len(statuses) == 1:
            return statuses[0]
        preview = statuses[:2]
        if len(statuses) > 2:
            preview.append(f"等{len(statuses)}个平台")
        return " / ".join(preview)
    return clean_spaces(fallback) or "以票务平台为准"


def make_signal_id(*, source_type: str, source_name: str, url: str, published_at: str | None, title: str) -> str:
    base = "|".join([source_type, source_name, url, published_at or "", clean_spaces(title)])
    digest = hashlib.sha1(base.encode("utf-8")).hexdigest()[:16]
    return f"signal-{digest}"
