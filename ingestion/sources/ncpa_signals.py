from __future__ import annotations

import re

from ..common import (
    FetchedSignal,
    SIGNAL_MATCH_STATUS_UNMATCHED,
    SOURCE_TYPE_OFFICIAL_CLOSED,
    clean_spaces,
    fetch_text,
    join_url,
    make_signal_id,
    parse_signal_datetime,
)


NCPA_NEWS_URL = "https://www.chncpa.org/zxdt_331/"
NCPA_BASE_URL = "https://www.chncpa.org/"
NCPA_SOURCE_NAME = "国家大剧院资讯动态"


def fetch_signals(limit: int = 12) -> list[FetchedSignal]:
    html = fetch_text(NCPA_NEWS_URL)
    pattern = re.compile(
        r'<li[^>]*>\s*<a href="(?P<link>[^"]+)"[^>]*>.*?<span>(?P<source>[^<]+)</span><h4 title=[\'"](?P<title>[^\'"]+)[\'"].*?<time>(?P<published_at>\d{4}\.\d{2}\.\d{2})</time>',
        re.S,
    )

    signals: list[FetchedSignal] = []
    seen_urls: set[str] = set()
    for match in pattern.finditer(html):
        url = join_url(NCPA_NEWS_URL, match.group("link"))
        if not url or url in seen_urls:
            continue
        seen_urls.add(url)
        title = clean_spaces(match.group("title"))
        published_at = parse_signal_datetime(match.group("published_at"))
        source_label = clean_spaces(match.group("source"))
        summary = clean_spaces(f"{source_label} | {match.group('published_at')}")
        signal_id = make_signal_id(
            source_type=SOURCE_TYPE_OFFICIAL_CLOSED,
            source_name=NCPA_SOURCE_NAME,
            url=url,
            published_at=published_at,
            title=title,
        )
        signals.append(
            {
                "id": signal_id,
                "show_id": None,
                "source_type": SOURCE_TYPE_OFFICIAL_CLOSED,
                "source_name": NCPA_SOURCE_NAME,
                "channel": "official_news_page",
                "title": title,
                "summary": summary,
                "url": url,
                "published_at": published_at,
                "credibility_level": "official",
                "match_status": SIGNAL_MATCH_STATUS_UNMATCHED,
                "raw_payload": {
                    "source_label": source_label,
                    "published_at_text": match.group("published_at"),
                    "list_url": NCPA_NEWS_URL,
                    "detail_url": url,
                },
            }
        )
        if len(signals) >= limit:
            break
    return signals
