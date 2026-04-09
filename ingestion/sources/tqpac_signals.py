from __future__ import annotations

from datetime import datetime
from typing import Any

from ..common import (
    FetchedSignal,
    SIGNAL_MATCH_STATUS_UNMATCHED,
    SOURCE_TYPE_OFFICIAL_CLOSED,
    TZ,
    clean_spaces,
    fetch_json,
    fetch_with_playwright,
    make_signal_id,
    parse_signal_datetime,
)


TQPAC_LAYOUT_API = "https://www.tqpac.com/cyy_gatewayapi/home/pub/v5/layouts?cityId=BL1034&page=HOME"
TQPAC_HOME_URL = "https://www.tqpac.com/"
TQPAC_SOURCE_NAME = "天桥艺术中心官网"


def _tqpac_detail_url(show_id: str | None) -> str:
    if not show_id:
        return TQPAC_HOME_URL
    return f"https://www.tqpac.com/content/{show_id}"


def _format_price(price_info: dict[str, Any] | None) -> str:
    if not price_info:
        return ""
    prefix = clean_spaces(str(price_info.get("prefix") or ""))
    yuan_num = clean_spaces(str(price_info.get("yuanNum") or ""))
    suffix = clean_spaces(str(price_info.get("suffix") or ""))
    return clean_spaces(f"{prefix}{yuan_num}{suffix}")


def _signal_from_show_value(value: dict[str, Any], *, section_name: str, channel: str) -> FetchedSignal:
    show_id = value.get("showId")
    url = _tqpac_detail_url(show_id)
    title = clean_spaces(value.get("title") or value.get("showName") or "")
    published_at = None
    if value.get("time") and not value.get("timeDesc", "").startswith("已开演"):
        published_at = datetime.fromtimestamp(int(value["time"]) / 1000, tz=TZ).isoformat()
    summary_parts = [
        clean_spaces(section_name),
        clean_spaces(value.get("timeDesc") or value.get("showDate") or ""),
        clean_spaces(value.get("venueName") or ""),
        _format_price(value.get("priceInfo")) or clean_spaces(value.get("price") or ""),
    ]
    summary = clean_spaces(" | ".join(part for part in summary_parts if part))
    signal_id = make_signal_id(
        source_type=SOURCE_TYPE_OFFICIAL_CLOSED,
        source_name=TQPAC_SOURCE_NAME,
        url=url,
        published_at=published_at,
        title=title,
    )
    return {
        "id": signal_id,
        "show_id": None,
        "source_type": SOURCE_TYPE_OFFICIAL_CLOSED,
        "source_name": TQPAC_SOURCE_NAME,
        "channel": channel,
        "title": title,
        "summary": summary,
        "url": url,
        "published_at": published_at,
        "credibility_level": "official",
        "match_status": SIGNAL_MATCH_STATUS_UNMATCHED,
        "raw_payload": {
            "external_show_id": show_id,
            "time_desc": value.get("timeDesc"),
            "show_date": value.get("showDate"),
            "venue_name": value.get("venueName"),
            "show_type": value.get("showType"),
            "show_type_desc": value.get("showTypeDesc"),
        },
    }


def _extract_signals_from_layout_payload(data: dict[str, Any], *, limit: int) -> list[FetchedSignal]:
    components = (data.get("data") or {}).get("components") or []
    signals: list[FetchedSignal] = []

    for component in components:
        component_type = component.get("type") or ""
        section_name = clean_spaces(component.get("name") or component.get("ruleName") or "")

        if component_type == "HOT_ROB":
            for item in component.get("items") or []:
                info = item.get("hotRobInfo") or {}
                signals.append(_signal_from_show_value(info, section_name=section_name or "热抢", channel="official_spa_layout"))

        if component_type == "SHOW_LIST":
            group = (component.get("items") or [{}])[0]
            section_label = section_name or clean_spaces(group.get("ruleName") or group.get("ruleType") or "官方推荐")
            for value in group.get("values") or []:
                signals.append(_signal_from_show_value(value, section_name=section_label, channel="official_spa_layout"))

        if len(signals) >= limit:
            break

    deduped: dict[str, FetchedSignal] = {}
    for signal in signals:
        deduped.setdefault(signal["id"], signal)
        if len(deduped) >= limit:
            break
    return list(deduped.values())


def _extract_signals_with_playwright(limit: int) -> list[FetchedSignal]:
    html = fetch_with_playwright(TQPAC_HOME_URL)
    cards: list[FetchedSignal] = []
    seen: set[str] = set()
    import re

    pattern = re.compile(r'href="(?P<link>/content/[^"]+)"[^>]*>(?P<body>.*?)</a>', re.S)
    for match in pattern.finditer(html):
        url = f"https://www.tqpac.com{match.group('link')}"
        if url in seen:
            continue
        seen.add(url)
        body = match.group("body")
        title_match = re.search(r'>([^<>]{4,80})<', body)
        title = clean_spaces(title_match.group(1) if title_match else "")
        if not title:
            continue
        signal_id = make_signal_id(
            source_type=SOURCE_TYPE_OFFICIAL_CLOSED,
            source_name=TQPAC_SOURCE_NAME,
            url=url,
            published_at=None,
            title=title,
        )
        cards.append(
            {
                "id": signal_id,
                "show_id": None,
                "source_type": SOURCE_TYPE_OFFICIAL_CLOSED,
                "source_name": TQPAC_SOURCE_NAME,
                "channel": "official_spa_layout",
                "title": title,
                "summary": "天桥艺术中心官网首页动态",
                "url": url,
                "published_at": None,
                "credibility_level": "official",
                "match_status": SIGNAL_MATCH_STATUS_UNMATCHED,
                "raw_payload": {"fallback": "playwright"},
            }
        )
        if len(cards) >= limit:
            break
    return cards


def fetch_signals(limit: int = 12) -> list[FetchedSignal]:
    data = fetch_json(TQPAC_LAYOUT_API)
    signals = _extract_signals_from_layout_payload(data, limit=limit)
    if signals:
        return signals
    return _extract_signals_with_playwright(limit)
