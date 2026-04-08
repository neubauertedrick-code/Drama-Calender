from __future__ import annotations

import importlib.util
import sys
from datetime import datetime
from functools import lru_cache
from pathlib import Path
from types import ModuleType
from typing import Any


ROOT = Path(__file__).resolve().parents[1]
LEGACY_SCRIPT = ROOT / "scripts" / "update_theatre_calendar.py"


@lru_cache
def load_legacy_module() -> ModuleType:
    spec = importlib.util.spec_from_file_location("legacy_theatre_calendar", LEGACY_SCRIPT)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Unable to load legacy script from {LEGACY_SCRIPT}")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def run_legacy_pipeline(*, previous_payload: dict[str, Any] | None = None, today: str | None = None) -> dict[str, Any]:
    legacy = load_legacy_module()

    today_value = datetime.now(legacy.TZ).date()
    if today:
        today_value = datetime.strptime(today, "%Y-%m-%d").date()

    events = legacy.fetch_ncpa_products(today_value) + legacy.fetch_bjry_products(today_value)
    events.sort(key=legacy.sort_key)
    legacy.enrich_events(events)
    legacy.mark_new_items(events, legacy.previous_event_ids(previous_payload))

    generated_at = datetime.now(legacy.TZ).replace(second=0, microsecond=0)
    current_changes = legacy.build_current_changes(events, previous_payload, generated_at)
    changes = legacy.merge_change_history(previous_payload, current_changes)
    shows = legacy.build_shows(events, changes)
    payload = legacy.build_payload(
        events=events,
        shows=shows,
        changes=changes,
        current_changes=current_changes,
        generated_at=generated_at,
    )
    show_source_keys = {show["id"]: show.get("source_key", "") for show in payload["shows"]}
    for change in payload["changes"]:
        change.setdefault("source_key", show_source_keys.get(change["show_id"], ""))
    return payload
