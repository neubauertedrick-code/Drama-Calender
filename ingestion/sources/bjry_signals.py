from __future__ import annotations

from ..common import (
    FetchedSignal,
    SIGNAL_MATCH_STATUS_UNMATCHED,
    SOURCE_TYPE_OFFICIAL_CLOSED,
    clean_spaces,
    fetch_json,
    make_signal_id,
    parse_signal_datetime,
    text_excerpt,
)


BJRY_ARTICLE_PAGE_API = "https://www.bjry.com/api/open/portal/article/page"
BJRY_ARTICLE_DETAIL_API = "https://www.bjry.com/api/open/portal/article/getById/{article_id}"
BJRY_SOURCE_NAME = "北京人艺文章中心"


def _fetch_recent_article_stubs(page_size: int = 10, pages_from_end: int = 2) -> list[dict]:
    first_page = fetch_json(BJRY_ARTICLE_PAGE_API, method="POST", payload={"pageNo": 1, "pageSize": page_size})
    page_data = first_page.get("data") or {}
    total_pages = int(page_data.get("totalPage") or 1)

    items: list[dict] = []
    start_page = max(1, total_pages - pages_from_end + 1)
    for page_no in range(total_pages, start_page - 1, -1):
        data = fetch_json(BJRY_ARTICLE_PAGE_API, method="POST", payload={"pageNo": page_no, "pageSize": page_size})
        items.extend((data.get("data") or {}).get("data") or [])
    items.sort(key=lambda item: item.get("publishDate") or item.get("createTime") or "", reverse=True)
    return items


def fetch_signals(limit: int = 12) -> list[FetchedSignal]:
    article_stubs = _fetch_recent_article_stubs()
    signals: list[FetchedSignal] = []
    for stub in article_stubs[:limit]:
        article_id = stub.get("id")
        if not article_id:
            continue
        detail = fetch_json(BJRY_ARTICLE_DETAIL_API.format(article_id=article_id))
        article = detail.get("data") or {}
        title = clean_spaces(article.get("title") or stub.get("title") or "")
        published_at = parse_signal_datetime(article.get("publishDate") or stub.get("publishDate") or stub.get("createTime"))
        url = f"https://www.bjry.com/#/article/detail/{article_id}"
        summary = text_excerpt(article.get("body") or article.get("summary") or "", max_length=180)
        signal_id = make_signal_id(
            source_type=SOURCE_TYPE_OFFICIAL_CLOSED,
            source_name=BJRY_SOURCE_NAME,
            url=url,
            published_at=published_at,
            title=title,
        )
        signals.append(
            {
                "id": signal_id,
                "show_id": None,
                "source_type": SOURCE_TYPE_OFFICIAL_CLOSED,
                "source_name": BJRY_SOURCE_NAME,
                "channel": "official_article_api",
                "title": title,
                "summary": summary,
                "url": url,
                "published_at": published_at,
                "credibility_level": "official",
                "match_status": SIGNAL_MATCH_STATUS_UNMATCHED,
                "raw_payload": {
                    "article_id": article_id,
                    "level1": article.get("level1"),
                    "level2": article.get("level2"),
                    "source": article.get("source"),
                    "image": article.get("image"),
                    "create_time": article.get("createTime"),
                    "publish_time": article.get("publishDate"),
                },
            }
        )
    return signals
