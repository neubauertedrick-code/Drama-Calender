from __future__ import annotations

import re
from datetime import date
from urllib.parse import quote

from ..common import (
    BEIJING_CITY,
    CONNECTOR_KIND_VENUE,
    FetchedEvent,
    clean_spaces,
    fetch_json,
    fetch_text,
    infer_beijing_district,
    normalize_category,
    normalize_url,
    strip_tags,
)


NCPA_SEARCH_URL = "https://www.chncpa.org/was5/web/search?channelid=242606&page={page}&searchword={searchword}"
NCPA_PRODUCT_API = "https://openapi.chncpa.org/product/detail?productId={product_id}&channel=pc"
NCPA_CONFIGS = (
    {"key": "41", "name": "国家大剧院", "genre": "话剧"},
    {"key": "191", "name": "国家大剧院", "genre": "音乐剧"},
)


def parse_ncpa_datetime_label(label: str) -> tuple[str, str | None]:
    match = re.search(r"(\d{4}-\d{2}-\d{2}).*?(\d{2}:\d{2})?$", label)
    if not match:
        raise ValueError(f"Unexpected NCPA session label: {label}")
    return match.group(1), match.group(2)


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


def fetch_events(today_value: date) -> list[FetchedEvent]:
    events: list[FetchedEvent] = []
    seen_event_ids: set[str] = set()

    for config in NCPA_CONFIGS:
        search_expr = f"jssj>='{today_value.isoformat()}' and yclb='{config['key']}'"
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
                session_id = session.get("sessionId")
                session_label = session.get("sessionDate")
                if not session_id or not session_label:
                    continue
                event_id = f"ncpa-{product_id}-{session_id}"
                if event_id in seen_event_ids:
                    continue
                seen_event_ids.add(event_id)
                session_date, session_time = parse_ncpa_datetime_label(session_label)
                price_names = [price["name"] for price in session.get("sessionPrices", []) if price.get("name")]
                venue_name = clean_spaces(detail_data.get("venueName") or product["venue"])
                title = clean_spaces(detail_data.get("productName") or product["title"])
                description = clean_spaces(detail_data.get("productPageDescription") or "")
                events.append(
                    {
                        "id": event_id,
                        "show_id": f"ncpa-{product_id}",
                        "title": title,
                        "genre": config["genre"],
                        "category": normalize_category(config["genre"], title=title, description=description),
                        "source": config["name"],
                        "source_key": "ncpa",
                        "connector_key": "ncpa_official",
                        "connector_kind": CONNECTOR_KIND_VENUE,
                        "venue": venue_name,
                        "venue_name": venue_name,
                        "district": infer_beijing_district(venue_name),
                        "city": BEIJING_CITY,
                        "date": session_date,
                        "time": session_time,
                        "time_label": session_label,
                        "status": clean_spaces(session.get("sessionSaleStatus") or detail_data.get("productSaleStatus") or ""),
                        "price": clean_spaces(" / ".join(price_names) if price_names else product["price"]),
                        "booking_url": f"https://wticket.chncpa.org/product.html?id={product_id}",
                        "detail_url": f"https://wticket.chncpa.org/product.html?id={product_id}",
                        "poster_url": normalize_url(detail_data.get("productImageMax") or product["image"]),
                        "description": description,
                        "raw_time_desc": clean_spaces(detail_data.get("sessionStartTimes") or ""),
                        "source_reference": f"https://www.chncpa.org/searchall/?typey={config['key']}&typec=",
                    }
                )

    return events
