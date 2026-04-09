from __future__ import annotations

import hashlib
import html
import json
import re
import subprocess
from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
from typing import Any, TypedDict
from urllib.parse import urljoin
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


APP_TITLE = "Beijing Theatre Planner"
APP_DESCRIPTION = "面向北京音乐剧和话剧爱好者的手机端购票决策台，帮你在月历里发现剧目、标记想看，并快速看到排期与票务变化。"
NOTES = [
    "数据来自国家大剧院、北京人艺等官方公开页面、公开接口与官方动态入口。",
    "票务状态、票价与临时加场可能随官方页面变化，请以下方链接为准。",
    "官方动态与信号为系统自动抓取和摘要结果，存在延迟或匹配不准确的可能。",
]
SOURCE_OPTIONS = [
    {"key": "all", "label": "全部"},
    {"key": "ncpa", "label": "国家大剧院"},
    {"key": "bjry", "label": "北京人艺"},
]
CHANGE_HISTORY_LIMIT = 180

SOURCE_TYPE_OFFICIAL_OPEN = "official_open"
SOURCE_TYPE_OFFICIAL_CLOSED = "official_closed"
SOURCE_TYPE_TICKETING_PLATFORM = "ticketing_platform"
SOURCE_TYPE_SOCIAL_SIGNAL = "social_signal"

SIGNAL_MATCH_STATUS_MATCHED = "matched"
SIGNAL_MATCH_STATUS_UNMATCHED = "unmatched"

try:
    TZ = ZoneInfo("Asia/Shanghai")
except ZoneInfoNotFoundError:
    TZ = timezone(timedelta(hours=8))

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/123.0.0.0 Safari/537.36"
)


class FetchedEvent(TypedDict):
    id: str
    show_id: str
    title: str
    genre: str
    source: str
    source_key: str
    venue: str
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
    value = re.sub(r"[“”\"'《》【】\[\]（）()、，。！？!?:：·\-_/]", "", value)
    value = re.sub(r"\s+", "", value)
    return value


def parse_date(value: str) -> str:
    value = value.strip().replace(".", "-").replace("/", "-")
    return datetime.strptime(value, "%Y-%m-%d").date().isoformat()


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


def parse_signal_datetime(value: str | None) -> str | None:
    if not value:
        return None
    text = clean_spaces(value)
    text = text.replace("/", "-").replace(".", "-")
    match = re.search(r"(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2}:\d{2}|\d{2}:\d{2}))?", text)
    if not match:
        return None
    date_part = match.group(1)
    time_part = match.group(2) or "00:00:00"
    if len(time_part) == 5:
        time_part += ":00"
    dt = datetime.fromisoformat(f"{date_part}T{time_part}").replace(tzinfo=TZ)
    return dt.isoformat()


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
    dt = datetime.combine(datetime.strptime(value_date, "%Y-%m-%d").date(), dt_time, TZ)
    return dt.isoformat()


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
    return f"{month}月{day}日 全日"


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


def text_excerpt(value: str, *, max_length: int = 160) -> str:
    cleaned = clean_spaces(strip_tags(value))
    if len(cleaned) <= max_length:
        return cleaned
    return cleaned[: max_length - 1].rstrip() + "…"


def make_signal_id(*, source_type: str, source_name: str, url: str, published_at: str | None, title: str) -> str:
    base = "|".join([source_type, source_name, url, published_at or "", clean_spaces(title)])
    digest = hashlib.sha1(base.encode("utf-8")).hexdigest()[:16]
    return f"signal-{digest}"
