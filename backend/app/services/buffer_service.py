from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import UTC, date, datetime
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from ..models import BufferDraft, BufferDraftRow, Event, User, UserEventSelection

STATUS_VALUES = {"watch", "bought", "seen"}
CAST_SPLIT_PATTERN = re.compile(r"\s*(?:/|／|\||｜|,|，|、|&|＆)\s*")
DATE_PATTERNS = [
    re.compile(r"(?P<year>20\d{2})[./-](?P<month>\d{1,2})[./-](?P<day>\d{1,2})"),
    re.compile(r"(?P<month>\d{1,2})月(?P<day>\d{1,2})日"),
    re.compile(r"(?<!\d)(?P<month>\d{1,2})[./-](?P<day>\d{1,2})(?!\d)"),
]
TIME_PATTERNS = [
    re.compile(r"(?<!\d)(?P<hour>\d{1,2})[:：.](?P<minute>\d{2})(?!\d)"),
    re.compile(r"(?P<hour>\d{1,2})点(?P<minute>\d{2})?"),
]
VENUE_KEYWORDS = (
    "剧场",
    "剧院",
    "大剧院",
    "艺术中心",
    "文化中心",
    "音乐厅",
    "Theatre",
    "Theater",
    "Hall",
    "Center",
    "Centre",
)
NOISE_PATTERN = re.compile(r"[《》<>【】\[\]\(\)]")
SEPARATOR_PATTERN = re.compile(r"\s*(?:-|—|–|｜|\|)\s*")


@dataclass
class ParsedRow:
    raw_line: str
    normalized_title: str
    normalized_date: str
    normalized_time: str
    venue_name: str
    cast_text: str
    notes: str
    match_status: str


def utcnow_iso() -> datetime:
    return datetime.now(UTC)


def normalize_text(value: str) -> str:
    lowered = value.strip().lower()
    lowered = NOISE_PATTERN.sub("", lowered)
    return re.sub(r"[\s\-_/|｜·•，,。.:：]+", "", lowered)


def split_cast_members(value: str) -> list[str]:
    seen: set[str] = set()
    members: list[str] = []
    for item in CAST_SPLIT_PATTERN.split(value or ""):
        cleaned = item.strip()
        if not cleaned or cleaned in seen:
            continue
        seen.add(cleaned)
        members.append(cleaned)
    return members


def normalize_preferences(preferences: dict[str, Any] | None) -> dict[str, Any]:
    payload = dict(preferences or {})

    def normalize_list(items: Any) -> list[str]:
        if not isinstance(items, list):
            return []
        seen: set[str] = set()
        normalized: list[str] = []
        for item in items:
            cleaned = str(item or "").strip()
            if not cleaned or cleaned in seen:
                continue
            seen.add(cleaned)
            normalized.append(cleaned)
        return normalized

    return {
        "home_district": str(payload.get("home_district") or "").strip(),
        "preferred_districts": normalize_list(payload.get("preferred_districts")),
        "followed_people": normalize_list(payload.get("followed_people")),
        "preferred_categories": normalize_list(payload.get("preferred_categories")),
    }


def serialize_user(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "preferences": normalize_preferences(user.preferences_json),
        "theme_id": user.theme_id or "",
        "created_at": user.created_at.isoformat() if user.created_at else "",
        "updated_at": user.updated_at.isoformat() if user.updated_at else "",
    }


def extract_date(text: str) -> tuple[str, str]:
    working = text
    current_year = datetime.now(UTC).year
    for pattern in DATE_PATTERNS:
        match = pattern.search(working)
        if not match:
            continue
        year = int(match.groupdict().get("year") or current_year)
        month = int(match.group("month"))
        day_value = int(match.group("day"))
        normalized = date(year, month, day_value).isoformat()
        working = f"{working[: match.start()]} {working[match.end() :]}"
        return normalized, working
    return "", working


def extract_time(text: str) -> tuple[str, str]:
    working = text
    for pattern in TIME_PATTERNS:
        match = pattern.search(working)
        if not match:
            continue
        hour = int(match.group("hour"))
        minute = int(match.group("minute") or 0)
        normalized = f"{hour:02d}:{minute:02d}"
        working = f"{working[: match.start()]} {working[match.end() :]}"
        return normalized, working
    return "", working


def _extract_labeled_segment(text: str, labels: tuple[str, ...]) -> tuple[str, str]:
    working = text
    for label in labels:
        pattern = re.compile(rf"(?:^|\s){re.escape(label)}[:：]?\s*(?P<value>.+)$", re.IGNORECASE)
        match = pattern.search(working)
        if not match:
            continue
        value = match.group("value").strip(" -|；;，,")
        working = working[: match.start()].strip()
        return value, working
    return "", working


def extract_notes(text: str) -> tuple[str, str]:
    return _extract_labeled_segment(text, ("note", "notes", "备注"))


def extract_cast(text: str) -> tuple[str, str]:
    cast_text, working = _extract_labeled_segment(text, ("cast", "casts", "卡司", "主演", "演员"))
    if cast_text:
        return cast_text, working

    slash_match = re.search(r"(?P<value>[\w\u4e00-\u9fff ]+(?:/[\w\u4e00-\u9fff ]+)+)$", text)
    if slash_match:
        return slash_match.group("value").strip(), text[: slash_match.start()].strip()
    return "", text


def extract_venue(text: str) -> tuple[str, str]:
    if "@" in text:
        before, _, after = text.partition("@")
        return after.strip(" -|"), before.strip()

    labeled, working = _extract_labeled_segment(text, ("venue", "场馆", "剧场", "剧院"))
    if labeled:
        return labeled, working

    for keyword in VENUE_KEYWORDS:
        pattern = re.compile(rf"([\w\u4e00-\u9fff（）()·\-\s]{{0,40}}{re.escape(keyword)}[\w\u4e00-\u9fff（）()·\-\s]{{0,20}})")
        match = pattern.search(text)
        if not match:
            continue
        venue = match.group(1).strip(" -|")
        remaining = f"{text[: match.start()]} {text[match.end() :]}"
        return venue, remaining
    return "", text


def cleanup_title(text: str) -> str:
    compact = SEPARATOR_PATTERN.sub(" ", text)
    compact = re.sub(r"\s+", " ", compact)
    return compact.strip(" -|,，;；")


def parse_raw_line(raw_line: str) -> ParsedRow | None:
    stripped = raw_line.strip()
    if not stripped:
        return None

    stripped = re.sub(r"^\s*(?:[-*•●▪◦]|\d+[.)、])\s*", "", stripped)
    notes, working = extract_notes(stripped)
    date_value, working = extract_date(working)
    time_value, working = extract_time(working)
    cast_text, working = extract_cast(working)
    venue_name, working = extract_venue(working)
    title = cleanup_title(working)

    match_status = "unmatched"
    if not title or not date_value:
        match_status = "invalid"

    return ParsedRow(
        raw_line=stripped,
        normalized_title=title,
        normalized_date=date_value,
        normalized_time=time_value,
        venue_name=venue_name,
        cast_text=cast_text,
        notes=notes,
        match_status=match_status,
    )


def score_candidate(row: BufferDraftRow, event: Event) -> int:
    score = 40 if row.normalized_date == event.event_date.isoformat() else 0
    if row.normalized_time and row.normalized_time == (event.event_time or ""):
        score += 20

    row_title = normalize_text(row.normalized_title)
    event_title = normalize_text(event.short_title or event.title)
    if row_title and event_title:
        if row_title == event_title:
            score += 25
        elif row_title in event_title or event_title in row_title:
            score += 18

    row_venue = normalize_text(row.venue_name)
    event_venue = normalize_text(event.venue_name or event.venue)
    if row_venue and event_venue:
        if row_venue == event_venue:
            score += 10
        elif row_venue in event_venue or event_venue in row_venue:
            score += 7

    row_cast = [normalize_text(item) for item in split_cast_members(row.cast_text)]
    event_cast = normalize_text(event.cast_text or "")
    if row_cast and event_cast and any(item and item in event_cast for item in row_cast):
        score += 5

    return score


def apply_match(db: Session, row: BufferDraftRow) -> None:
    row.matched_event_id = None
    row.match_score = 0

    if row.match_status == "invalid" or not row.normalized_date:
        row.match_status = "invalid"
        return

    target_date = date.fromisoformat(row.normalized_date)
    query = select(Event).where(Event.event_date == target_date)
    if row.normalized_time:
        query = query.where(Event.event_time == row.normalized_time)
    candidates = db.execute(query).scalars().all()

    if not candidates and row.normalized_time:
        candidates = db.execute(select(Event).where(Event.event_date == target_date)).scalars().all()

    best_event: Event | None = None
    best_score = 0
    for event in candidates:
        score = score_candidate(row, event)
        if score > best_score:
            best_event = event
            best_score = score

    row.match_score = best_score
    if best_event and best_score >= 70:
        row.matched_event_id = best_event.id
        row.match_status = "matched"
        return

    row.match_status = "unmatched"


def derive_parse_status(rows: list[BufferDraftRow]) -> str:
    if not rows:
        return "empty"
    if any(row.match_status in {"invalid", "unmatched"} for row in rows):
        return "needs_review"
    return "matched"


def build_draft_rows(db: Session, draft: BufferDraft, raw_text: str) -> list[BufferDraftRow]:
    rows: list[BufferDraftRow] = []
    for index, raw_line in enumerate(raw_text.splitlines()):
        parsed = parse_raw_line(raw_line)
        if not parsed:
            continue
        row = BufferDraftRow(
            draft_id=draft.id,
            raw_line=parsed.raw_line,
            normalized_title=parsed.normalized_title,
            normalized_date=parsed.normalized_date,
            normalized_time=parsed.normalized_time,
            venue_name=parsed.venue_name,
            cast_text=parsed.cast_text,
            notes=parsed.notes,
            match_status=parsed.match_status,
            sort_order=index,
        )
        apply_match(db, row)
        rows.append(row)
    return rows


def get_owned_draft(db: Session, draft_id: int, user_id: int) -> BufferDraft:
    draft = db.execute(
        select(BufferDraft)
        .where(BufferDraft.id == draft_id, BufferDraft.user_id == user_id)
        .options(joinedload(BufferDraft.rows).joinedload(BufferDraftRow.matched_event))
    ).unique().scalar_one_or_none()
    if not draft:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Draft not found")
    draft.rows.sort(key=lambda item: item.sort_order)
    return draft


def serialize_buffer_row(row: BufferDraftRow) -> dict[str, Any]:
    return {
        "id": row.id,
        "raw_line": row.raw_line,
        "normalized_title": row.normalized_title,
        "normalized_date": row.normalized_date,
        "normalized_time": row.normalized_time,
        "venue_name": row.venue_name,
        "cast_text": row.cast_text,
        "notes": row.notes,
        "matched_event_id": row.matched_event_id,
        "match_status": row.match_status,
        "match_score": row.match_score,
        "sort_order": row.sort_order,
        "canonical_event": dict(row.matched_event.raw_payload or {}) if row.matched_event else None,
        "cast_members": split_cast_members(row.cast_text),
    }


def serialize_buffer_draft(draft: BufferDraft) -> dict[str, Any]:
    rows = sorted(draft.rows, key=lambda item: item.sort_order)
    detected_people = sorted({member for row in rows for member in split_cast_members(row.cast_text)})
    return {
        "id": draft.id,
        "raw_text": draft.raw_text,
        "parse_status": draft.parse_status,
        "created_at": draft.created_at.isoformat() if draft.created_at else "",
        "updated_at": draft.updated_at.isoformat() if draft.updated_at else "",
        "rows": [serialize_buffer_row(row) for row in rows],
        "detected_people": detected_people,
    }


def create_draft(db: Session, user: User, raw_text: str) -> dict[str, Any]:
    draft = BufferDraft(user_id=user.id, raw_text=raw_text.strip(), parse_status="empty")
    db.add(draft)
    db.flush()

    rows = build_draft_rows(db, draft, raw_text)
    db.add_all(rows)
    draft.rows = rows
    draft.parse_status = derive_parse_status(rows)
    draft.updated_at = utcnow_iso()
    db.commit()

    return serialize_buffer_draft(get_owned_draft(db, draft.id, user.id))


def rebuild_draft(db: Session, draft: BufferDraft, raw_text: str) -> BufferDraft:
    for row in list(draft.rows):
        db.delete(row)
    db.flush()
    draft.raw_text = raw_text.strip()
    rows = build_draft_rows(db, draft, raw_text)
    db.add_all(rows)
    draft.rows = rows
    draft.parse_status = derive_parse_status(rows)
    draft.updated_at = utcnow_iso()
    return draft


def update_draft(
    db: Session,
    user: User,
    draft_id: int,
    *,
    raw_text: str | None = None,
    row_updates: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    draft = get_owned_draft(db, draft_id, user.id)

    if raw_text is not None:
        rebuild_draft(db, draft, raw_text)

    if row_updates:
        rows_by_id = {row.id: row for row in draft.rows}
        for payload in row_updates:
            row = rows_by_id.get(int(payload["id"]))
            if not row:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Draft row not found")
            for field in ("normalized_title", "normalized_date", "normalized_time", "venue_name", "cast_text", "notes"):
                if field in payload and payload[field] is not None:
                    setattr(row, field, str(payload[field]).strip())
            row.match_status = "invalid" if not row.normalized_title or not row.normalized_date else "unmatched"
            apply_match(db, row)

    draft.parse_status = derive_parse_status(draft.rows)
    draft.updated_at = utcnow_iso()
    db.commit()
    return serialize_buffer_draft(get_owned_draft(db, draft.id, user.id))


def build_selection_snapshot(row: BufferDraftRow, event: Event | None) -> dict[str, Any]:
    return {
        "title_snapshot": row.normalized_title or (event.short_title if event else "") or (event.title if event else ""),
        "date_snapshot": row.normalized_date or (event.event_date.isoformat() if event else ""),
        "time_snapshot": row.normalized_time or (event.event_time if event else None),
        "venue_snapshot": row.venue_name or (event.venue_name if event else "") or (event.venue if event else ""),
        "city_snapshot": event.city if event else "",
        "district_snapshot": event.district if event else "",
        "cast_snapshot": row.cast_text or (event.cast_text if event else ""),
    }


def upsert_selection(db: Session, user: User, row: BufferDraftRow, status_value: str) -> UserEventSelection:
    event = row.matched_event or (db.get(Event, row.matched_event_id) if row.matched_event_id else None)
    selection: UserEventSelection | None = None

    if event:
        selection = db.execute(
            select(UserEventSelection).where(
                UserEventSelection.user_id == user.id,
                UserEventSelection.canonical_event_id == event.id,
            )
        ).scalar_one_or_none()
    if not selection:
        selection = db.execute(
            select(UserEventSelection).where(
                UserEventSelection.user_id == user.id,
                UserEventSelection.source_draft_row_id == row.id,
            )
        ).scalar_one_or_none()

    snapshot = build_selection_snapshot(row, event)
    if selection:
        for key, value in snapshot.items():
            setattr(selection, key, value)
        selection.canonical_event_id = event.id if event else None
        selection.source_draft_row_id = row.id
        if not (status_value == "watch" and selection.status in {"bought", "seen"}):
            selection.status = status_value
        selection.updated_at = utcnow_iso()
        return selection

    selection = UserEventSelection(
        user_id=user.id,
        canonical_event_id=event.id if event else None,
        source_draft_row_id=row.id,
        status=status_value,
        **snapshot,
    )
    db.add(selection)
    return selection


def serialize_event_selection(selection: UserEventSelection) -> dict[str, Any]:
    return {
        "id": selection.id,
        "canonical_event_id": selection.canonical_event_id,
        "source_draft_row_id": selection.source_draft_row_id,
        "status": selection.status,
        "title_snapshot": selection.title_snapshot,
        "date_snapshot": selection.date_snapshot,
        "time_snapshot": selection.time_snapshot,
        "venue_snapshot": selection.venue_snapshot,
        "city_snapshot": selection.city_snapshot,
        "district_snapshot": selection.district_snapshot,
        "cast_snapshot": selection.cast_snapshot,
        "created_at": selection.created_at.isoformat() if selection.created_at else "",
        "updated_at": selection.updated_at.isoformat() if selection.updated_at else "",
        "canonical_event": dict(selection.canonical_event.raw_payload or {}) if selection.canonical_event else None,
    }


def import_draft(
    db: Session,
    user: User,
    draft_id: int,
    *,
    row_ids: list[int] | None = None,
    status_value: str = "watch",
) -> dict[str, Any]:
    if status_value not in STATUS_VALUES:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid selection status")

    draft = get_owned_draft(db, draft_id, user.id)
    rows = [row for row in draft.rows if row.match_status != "invalid"]
    if row_ids:
        allowed_ids = {int(item) for item in row_ids}
        rows = [row for row in rows if row.id in allowed_ids]

    imported: list[UserEventSelection] = []
    for row in rows:
        imported.append(upsert_selection(db, user, row, status_value))

    draft.parse_status = "imported"
    draft.updated_at = utcnow_iso()
    db.commit()

    selection_ids = [selection.id for selection in imported]
    return {
        "draft": serialize_buffer_draft(get_owned_draft(db, draft.id, user.id)),
        "imported_count": len(selection_ids),
        "selections": list_user_event_selections(db, user, selection_ids=selection_ids),
    }


def list_user_event_selections(
    db: Session,
    user: User,
    *,
    month: str | None = None,
    status_value: str | None = None,
    selection_ids: list[int] | None = None,
) -> list[dict[str, Any]]:
    query = (
        select(UserEventSelection)
        .where(UserEventSelection.user_id == user.id)
        .options(joinedload(UserEventSelection.canonical_event))
        .order_by(UserEventSelection.date_snapshot.asc(), UserEventSelection.time_snapshot.asc(), UserEventSelection.created_at.asc())
    )
    if month:
        query = query.where(UserEventSelection.date_snapshot.like(f"{month}-%"))
    if status_value:
        query = query.where(UserEventSelection.status == status_value)
    if selection_ids:
        query = query.where(UserEventSelection.id.in_(selection_ids))

    rows = db.execute(query).unique().scalars().all()
    return [serialize_event_selection(row) for row in rows]


def update_user_settings(
    db: Session,
    user: User,
    *,
    preferences: dict[str, Any] | None = None,
    theme_id: str | None = None,
) -> dict[str, Any]:
    if preferences is not None:
        user.preferences_json = normalize_preferences(preferences)
    if theme_id is not None:
        user.theme_id = theme_id.strip()
    user.updated_at = utcnow_iso()
    db.add(user)
    db.commit()
    db.refresh(user)
    return serialize_user(user)


def update_event_selection_status(
    db: Session,
    user: User,
    selection_id: int,
    *,
    status_value: str,
) -> dict[str, Any]:
    if status_value not in STATUS_VALUES:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid selection status")

    selection = db.execute(
        select(UserEventSelection)
        .where(UserEventSelection.id == selection_id, UserEventSelection.user_id == user.id)
        .options(joinedload(UserEventSelection.canonical_event))
    ).unique().scalar_one_or_none()
    if not selection:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selection not found")

    selection.status = status_value
    selection.updated_at = utcnow_iso()
    db.add(selection)
    db.commit()
    db.refresh(selection)
    return serialize_event_selection(selection)
