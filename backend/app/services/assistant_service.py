from __future__ import annotations

import re
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Event, Show
from .query_service import _format_generated_at, get_latest_payload, get_latest_successful_sync

MONTH_EXPLICIT_PATTERN = re.compile(r"(20\d{2})[年/-]?(1[0-2]|0?[1-9])月?")
MONTH_ONLY_PATTERN = re.compile(r"(?<!\d)(1[0-2]|0?[1-9])月")
TOKEN_PATTERN = re.compile(r"[\u4e00-\u9fffA-Za-z·]{2,16}")
SPLIT_PATTERN = re.compile(r"[\s,，、/|]+")
PERSON_FALLBACK_PATTERN = re.compile(
    r"(?:看到|看|追|找|蹲|等)([\u4e00-\u9fffA-Za-z·]{2,12}?)(?:的(?:剧目|戏|演出)|(?:剧目|戏|演出)|$)"
)
NAME_CLEAN_PATTERN = re.compile(
    r"(领衔主演|主演|导演|编剧|监制|出品人|制作人|特别出演|演员阵容|演员|卡司|指挥|作曲|领衔|作品)"
)

CATEGORY_ALIASES: dict[str, list[str]] = {
    "音乐剧": ["音乐剧"],
    "话剧": ["话剧"],
    "戏剧": ["戏剧", "舞台剧", "戏"],
    "舞剧": ["舞剧"],
    "戏曲": ["戏曲", "京剧", "昆曲", "越剧", "评剧", "黄梅戏"],
    "音乐会": ["音乐会", "交响", "室内乐", "独奏", "合唱"],
    "演唱会": ["演唱会", "live"],
    "脱口秀": ["脱口秀", "相声"],
    "儿童剧": ["儿童剧", "亲子"],
}

STOP_PHRASES = [
    "帮我",
    "看看",
    "看下",
    "查下",
    "我想",
    "想在",
    "想看",
    "想知道",
    "能不能",
    "有没有",
    "有哪些",
    "有什么",
    "什么时候",
    "哪个月份",
    "哪个月份",
    "哪个月",
    "哪月",
    "月份",
    "看到",
    "看见",
    "找到",
    "剧目",
    "剧场",
    "剧院",
    "演出",
    "排期",
    "安排",
    "未来",
    "接下来",
    "最近",
    "北京",
    "地区",
    "所有",
    "全部",
    "信息",
    "哪些",
    "什么",
    "一下",
    "帮忙",
]


@dataclass
class NormalizedPreferences:
    home_district: str = ""
    preferred_districts: list[str] = field(default_factory=list)
    followed_people: list[str] = field(default_factory=list)
    preferred_categories: list[str] = field(default_factory=list)


@dataclass
class QueryIntent:
    months: list[str] = field(default_factory=list)
    people: list[str] = field(default_factory=list)
    categories: list[str] = field(default_factory=list)
    districts: list[str] = field(default_factory=list)
    venue_names: list[str] = field(default_factory=list)
    keywords: list[str] = field(default_factory=list)


def _dedupe(items: list[str]) -> list[str]:
    seen: set[str] = set()
    ordered: list[str] = []
    for item in items:
        value = (item or "").strip()
        if not value or value in seen:
            continue
        seen.add(value)
        ordered.append(value)
    return ordered


def _coerce_string_list(value: Any) -> list[str]:
    if isinstance(value, str):
        candidates = SPLIT_PATTERN.split(value)
    elif isinstance(value, list):
        candidates = [str(item) for item in value]
    else:
        return []
    return _dedupe([candidate.strip() for candidate in candidates if candidate and str(candidate).strip()])


def _normalize_preferences(raw_preferences: dict[str, Any] | None) -> NormalizedPreferences:
    raw = raw_preferences or {}
    return NormalizedPreferences(
        home_district=str(raw.get("home_district") or "").strip(),
        preferred_districts=_coerce_string_list(raw.get("preferred_districts")),
        followed_people=_coerce_string_list(raw.get("followed_people")),
        preferred_categories=_coerce_string_list(raw.get("preferred_categories")),
    )


def _get_available_months(events: list[Event]) -> list[str]:
    return _dedupe([row.event_date.isoformat()[:7] for row in events if row.event_date])


def _get_available_values(shows: list[Show], field_name: str) -> list[str]:
    return _dedupe([str(getattr(show, field_name, "") or "").strip() for show in shows])


def _month_key(year: int, month: int) -> str:
    return f"{year:04d}-{month:02d}"


def _next_month_key(today: date) -> str:
    if today.month == 12:
        return _month_key(today.year + 1, 1)
    return _month_key(today.year, today.month + 1)


def _extract_months(query: str, available_months: list[str]) -> list[str]:
    today = date.today()
    months: list[str] = []

    def add_month(month_key: str) -> None:
        if available_months and month_key not in available_months:
            return
        months.append(month_key)

    for year_value, month_value in MONTH_EXPLICIT_PATTERN.findall(query):
        add_month(_month_key(int(year_value), int(month_value)))

    if "本月" in query or "这个月" in query:
        add_month(_month_key(today.year, today.month))
    if "下月" in query or "下个月" in query:
        add_month(_next_month_key(today))

    if not months:
        for month_value in MONTH_ONLY_PATTERN.findall(query):
            add_month(_month_key(today.year, int(month_value)))

    return _dedupe(months)


def _split_people_from_cast(cast_text: str) -> list[str]:
    if not cast_text:
        return []

    candidates: list[str] = []
    for chunk in re.split(r"[、,，/|｜\s]+", cast_text):
        cleaned = NAME_CLEAN_PATTERN.sub("", chunk).strip("：:()（）· ")
        if not cleaned:
            continue
        if 2 <= len(cleaned) <= 12 and re.search(r"[\u4e00-\u9fffA-Za-z]", cleaned):
            candidates.append(cleaned)
    return _dedupe(candidates)


def _extract_people(query: str, shows: list[Show]) -> list[str]:
    candidates: set[str] = set()
    for show in shows:
        candidates.update(_split_people_from_cast(show.cast_text or ""))

    matches = [candidate for candidate in sorted(candidates, key=len, reverse=True) if candidate in query]
    if matches:
        return _dedupe(matches)

    fallback_matches = [match.strip("的") for match in PERSON_FALLBACK_PATTERN.findall(query)]
    return _dedupe(fallback_matches)


def _extract_categories(query: str) -> list[str]:
    matched: list[str] = []
    for canonical, aliases in CATEGORY_ALIASES.items():
        if any(alias in query for alias in aliases):
            matched.append(canonical)
    return _dedupe(matched)


def _extract_substring_matches(query: str, candidates: list[str]) -> list[str]:
    matches = [candidate for candidate in sorted(candidates, key=len, reverse=True) if candidate and candidate in query]
    return _dedupe(matches)


def _normalize_keyword_token(token: str) -> str:
    cleaned = token.strip().strip("？?。！，,、 ")
    cleaned = re.sub(r"(的剧目|的戏|的演出|剧目|演出|戏)$", "", cleaned)
    cleaned = re.sub(r"的$", "", cleaned)
    return cleaned.strip()


def _extract_keywords(query: str, intent: QueryIntent) -> list[str]:
    cleaned = query
    for phrase in STOP_PHRASES:
        cleaned = cleaned.replace(phrase, " ")
    for token in [*intent.people, *intent.categories, *intent.districts, *intent.venue_names]:
        cleaned = cleaned.replace(token, " ")
    cleaned = MONTH_EXPLICIT_PATTERN.sub(" ", cleaned)
    cleaned = MONTH_ONLY_PATTERN.sub(" ", cleaned)
    cleaned = cleaned.replace("本月", " ").replace("这个月", " ").replace("下个月", " ").replace("下月", " ")

    return _dedupe(
        [
            _normalize_keyword_token(token)
            for token in TOKEN_PATTERN.findall(cleaned)
            if token not in STOP_PHRASES and len(_normalize_keyword_token(token)) >= 2
        ]
    )


def _normalize_intent(query: str, shows: list[Show], events: list[Event]) -> QueryIntent:
    available_months = _get_available_months(events)
    available_districts = _get_available_values(shows, "district")
    available_venues = _get_available_values(shows, "venue_name")

    intent = QueryIntent(
        months=_extract_months(query, available_months),
        people=_extract_people(query, shows),
        categories=_extract_categories(query),
        districts=_extract_substring_matches(query, available_districts),
        venue_names=_extract_substring_matches(query, available_venues),
    )
    intent.keywords = _extract_keywords(query, intent)
    return intent


def _days_until(value: str | None) -> int | None:
    if not value:
        return None
    normalized = value if "T" in value else f"{value}T00:00:00"
    try:
        target = datetime.fromisoformat(normalized)
    except ValueError:
        return None
    return (target.date() - date.today()).days


def _matches_category_text(text: str, category: str) -> bool:
    aliases = CATEGORY_ALIASES.get(category, [category])
    lowered = text.lower()
    return any(alias.lower() in lowered for alias in aliases)


def _event_matches_filters(event: Event, intent: QueryIntent) -> bool:
    if intent.months and event.event_date.isoformat()[:7] not in intent.months:
        return False
    if intent.districts and (event.district or "") not in intent.districts:
        return False
    if intent.venue_names and not any(venue in (event.venue_name or "") for venue in intent.venue_names):
        return False
    if intent.categories:
        event_text = " ".join(
            filter(
                None,
                [
                    event.category or "",
                    event.genre or "",
                    event.title or "",
                    event.short_title or "",
                ],
            )
        )
        if not any(_matches_category_text(event_text, category) for category in intent.categories):
            return False
    return True


def _score_show(
    show: Show,
    *,
    candidate_events: list[Event],
    intent: QueryIntent,
    preferences: NormalizedPreferences,
) -> tuple[int, int, list[str]]:
    query_score = 0
    preference_score = 0
    reasons: list[str] = []
    query_reasons: list[str] = []

    haystack = " ".join(
        filter(
            None,
            [
                show.title or "",
                show.short_title or "",
                show.genre or "",
                show.category or "",
                show.venue_name or "",
                show.district or "",
                show.cast_text or "",
                show.source or "",
            ],
        )
    )

    if intent.people:
        matched_people = [person for person in intent.people if person in (show.cast_text or "") or person in show.title or person in show.short_title]
        if matched_people:
            query_score += 60 * len(matched_people)
            query_reasons.append(f"命中卡司 {matched_people[0]}")

    if intent.categories:
        matched_categories = [category for category in intent.categories if _matches_category_text(haystack, category)]
        if matched_categories:
            query_score += 24 * len(matched_categories)
            query_reasons.append(f"匹配类型 {matched_categories[0]}")

    if intent.districts and show.district in intent.districts:
        query_score += 18
        query_reasons.append(f"匹配区域 {show.district}")

    if intent.venue_names and any(venue in (show.venue_name or "") for venue in intent.venue_names):
        query_score += 24
        query_reasons.append(f"匹配场馆 {show.venue_name}")

    if intent.keywords:
        keyword_hits = [keyword for keyword in intent.keywords if keyword.lower() in haystack.lower()]
        if keyword_hits:
            query_score += 12 * len(keyword_hits)
            query_reasons.append(f"关键词命中 {keyword_hits[0]}")

    if intent.months and candidate_events:
        query_score += min(len(candidate_events), 4) * 3
        query_reasons.append(f"覆盖 {len(candidate_events)} 场目标月份场次")

    if preferences.home_district and show.district == preferences.home_district:
        preference_score += 6
        reasons.append(f"更贴近你的常驻区域 {show.district}")

    if show.district and show.district in preferences.preferred_districts:
        preference_score += 5
        reasons.append(f"符合偏好区域 {show.district}")

    followed_hits = [
        person
        for person in preferences.followed_people
        if person not in intent.people and (person in (show.cast_text or "") or person in show.title)
    ]
    if followed_hits:
        preference_score += 10 * len(followed_hits)
        reasons.append(f"命中你关注的人 {followed_hits[0]}")

    preferred_category_hits = [
        category
        for category in preferences.preferred_categories
        if category not in intent.categories and _matches_category_text(haystack, category)
    ]
    if preferred_category_hits:
        preference_score += 6 * len(preferred_category_hits)
        reasons.append(f"命中偏好类型 {preferred_category_hits[0]}")

    next_event_value = show.next_event_date.isoformat() if show.next_event_date else show.next_event_at.isoformat() if show.next_event_at else None
    days_until = _days_until(next_event_value)
    freshness_score = 0
    if days_until is not None:
        if days_until >= 0:
            freshness_score = max(0, 14 - min(days_until, 42) // 3)
        else:
            freshness_score = -10

    total_score = query_score + preference_score + freshness_score
    return total_score, query_score, _dedupe(query_reasons + reasons)


def _sort_recommendations(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    def sort_key(item: dict[str, Any]) -> tuple[int, str, str]:
        next_event_at = item["show"].get("next_event_at") or item["show"].get("next_event_date") or "9999-12-31"
        title = item["show"].get("short_title") or item["show"].get("title") or ""
        return (-item["match_score"], next_event_at, title)

    return sorted(items, key=sort_key)


def _build_month_buckets(events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    groups: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for event in events:
        month_key = (event.get("date") or "")[:7]
        if month_key:
            groups[month_key].append(event)

    buckets: list[dict[str, Any]] = []
    for month_key in sorted(groups.keys()):
        items = sorted(groups[month_key], key=lambda event: (event.get("date") or "", event.get("time") or ""))
        sample_dates = _dedupe([item.get("date", "") for item in items])[:3]
        show_ids = {item.get("show_id") for item in items if item.get("show_id")}
        buckets.append(
            {
                "month": month_key,
                "label": f"{month_key[:4]}年{int(month_key[5:7])}月",
                "event_count": len(items),
                "show_count": len(show_ids),
                "sample_dates": sample_dates,
                "headline": f"{len(items)} 场可看，涉及 {len(show_ids)} 个剧目",
            }
        )
    return buckets


def _build_summary(
    *,
    query: str,
    intent: QueryIntent,
    recommendations: list[dict[str, Any]],
    month_buckets: list[dict[str, Any]],
    fallback_used: bool,
    show_count: int,
    event_count: int,
) -> str:
    if not query.strip():
        if month_buckets:
            return f"我先按未来排期帮你整理了 {show_count} 个剧目、{event_count} 场演出，{month_buckets[0]['label']}最适合先下手安排。"
        return "我先按未来排期给你整理了当前最值得先看的演出。"

    focus_parts: list[str] = []
    if intent.people:
        focus_parts.append(f"卡司 {intent.people[0]}")
    if intent.categories:
        focus_parts.append(f"类型 {intent.categories[0]}")
    if intent.districts:
        focus_parts.append(f"区域 {intent.districts[0]}")
    if intent.venue_names:
        focus_parts.append(f"场馆 {intent.venue_names[0]}")
    if intent.months:
        focus_parts.append(intent.months[0])
    if not focus_parts and intent.keywords:
        focus_parts.append(intent.keywords[0])

    focus_label = " + ".join(focus_parts) if focus_parts else "未来北京演出"

    if fallback_used:
        return f"我先按“{focus_label}”查了当前已同步数据，还没有直接命中，就先把接下来最值得继续盯的月份和剧目收束给你。"

    if month_buckets:
        headline_months = "、".join(bucket["label"] for bucket in month_buckets[:2])
        return f"我按“{focus_label}”筛出了 {len(recommendations)} 个相关剧目、{event_count} 场未来演出，先重点看 {headline_months}。"

    return f"我按“{focus_label}”筛出了 {len(recommendations)} 个值得优先处理的剧目。"


def _build_follow_up_suggestions(
    *,
    intent: QueryIntent,
    month_buckets: list[dict[str, Any]],
    recommendations: list[dict[str, Any]],
    preferences: NormalizedPreferences,
) -> list[str]:
    suggestions: list[str] = []

    if month_buckets:
        suggestions.append(f"只看{month_buckets[0]['label']}")

    if recommendations:
        top_show = recommendations[0]["show"]
        title = top_show.get("short_title") or top_show.get("title") or "这部戏"
        venue_name = top_show.get("venue_name") or ""
        suggestions.append(f"把《{title}》加入想看并继续盯票")
        if venue_name:
            suggestions.append(f"只看{venue_name}")

    if intent.people:
        suggestions.append(f"{intent.people[0]}接下来还在哪些月份有演出")
    elif preferences.followed_people:
        suggestions.append(f"{preferences.followed_people[0]}最近有没有新排期")

    if preferences.home_district:
        suggestions.append(f"只看{preferences.home_district}附近")

    return _dedupe(suggestions)[:4]


def build_assistant_response(
    db: Session,
    *,
    query: str,
    preferences: dict[str, Any] | None = None,
) -> dict[str, Any]:
    normalized_preferences = _normalize_preferences(preferences)
    cleaned_query = (query or "").strip()

    future_events = db.execute(
        select(Event)
        .where(Event.event_date >= date.today())
        .order_by(Event.event_date.asc(), Event.event_time.asc(), Event.title.asc())
    ).scalars().all()
    shows = db.execute(select(Show).order_by(Show.next_event_at.asc(), Show.short_title.asc())).scalars().all()

    payload = get_latest_payload(db)
    latest_success = get_latest_successful_sync(db)
    generated_at, generated_at_label = _format_generated_at(latest_success, payload)

    intent = _normalize_intent(cleaned_query, shows, future_events)
    if not intent.people and intent.keywords and any(token in cleaned_query for token in ["看到", "看", "追", "卡司", "主演"]):
        probable_person = next((token for token in intent.keywords if 2 <= len(token) <= 6), "")
        if probable_person:
            intent.people = [probable_person]
            intent.keywords = [token for token in intent.keywords if token != probable_person]

    events_by_show: dict[str, list[Event]] = defaultdict(list)
    for row in future_events:
        events_by_show[row.show_id].append(row)

    query_has_filters = bool(
        intent.months or intent.people or intent.categories or intent.districts or intent.venue_names or intent.keywords
    )
    requires_event_filter = bool(intent.months or intent.categories or intent.districts or intent.venue_names)

    scored: list[dict[str, Any]] = []
    for show in shows:
        show_events = events_by_show.get(show.id, [])
        if not show_events:
            continue

        filtered_events = [event for event in show_events if _event_matches_filters(event, intent)]
        if requires_event_filter and not filtered_events:
            continue

        candidate_events = filtered_events or show_events
        total_score, query_score, reasons = _score_show(
            show,
            candidate_events=candidate_events,
            intent=intent,
            preferences=normalized_preferences,
        )

        if not cleaned_query and not reasons:
            reasons = ["近期有可看的未来场次"]

        scored.append(
            {
                "show": dict(show.raw_payload or {}),
                "matched_events": [dict(event.raw_payload or {}) for event in candidate_events[:4]],
                "all_matched_events": [dict(event.raw_payload or {}) for event in candidate_events],
                "match_score": total_score,
                "query_score": query_score,
                "reason_tags": reasons[:3],
                "relevance_reason": reasons[0] if reasons else "近期有可看的未来场次",
            }
        )

    sorted_items = _sort_recommendations(scored)
    if intent.people:
        direct_matches = [
            item for item in sorted_items if any(reason.startswith("命中卡司 ") for reason in item["reason_tags"])
        ]
    else:
        direct_matches = [item for item in sorted_items if item["query_score"] > 0]
    fallback_used = bool(query_has_filters and not direct_matches)
    selected_pool = direct_matches if direct_matches else sorted_items
    selected_recommendations = selected_pool[:6]

    bucket_source_events: list[dict[str, Any]] = []
    for item in selected_pool[:10]:
        bucket_source_events.extend(item["all_matched_events"])
    month_buckets = _build_month_buckets(bucket_source_events)

    event_count = sum(len(item["matched_events"]) for item in selected_recommendations)
    summary = _build_summary(
        query=cleaned_query,
        intent=intent,
        recommendations=selected_recommendations,
        month_buckets=month_buckets,
        fallback_used=fallback_used,
        show_count=len(selected_recommendations),
        event_count=event_count,
    )

    suggested_month = intent.months[0] if intent.months else month_buckets[0]["month"] if month_buckets else ""

    return {
        "generated_at": generated_at,
        "generated_at_label": generated_at_label,
        "query": cleaned_query,
        "summary": summary,
        "interpretation": {
            "people": intent.people,
            "categories": intent.categories,
            "districts": intent.districts,
            "venue_names": intent.venue_names,
            "months": intent.months,
            "keywords": intent.keywords,
            "fallback_used": fallback_used,
        },
        "coverage": {
            "show_count": len(shows),
            "future_event_count": len(future_events),
        },
        "suggested_month": suggested_month,
        "suggested_filters": {
            "month": suggested_month,
            "category": intent.categories[0] if intent.categories else "",
            "district": intent.districts[0] if intent.districts else "",
            "venue_name": intent.venue_names[0] if intent.venue_names else "",
        },
        "month_buckets": month_buckets,
        "recommendations": [
            {
                "show": item["show"],
                "matched_events": item["matched_events"],
                "match_score": item["match_score"],
                "reason_tags": item["reason_tags"],
                "relevance_reason": item["relevance_reason"],
            }
            for item in selected_recommendations
        ],
        "follow_up_suggestions": _build_follow_up_suggestions(
            intent=intent,
            month_buckets=month_buckets,
            recommendations=selected_recommendations,
            preferences=normalized_preferences,
        ),
    }
