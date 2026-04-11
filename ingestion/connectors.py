from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import date
from typing import Any, Callable, Iterable

from .common import SOURCE_OPTIONS
from .source_targets import SOURCE_TARGETS, SourceTarget
from .sources import (
    fetch_bjry_events,
    fetch_bjry_signals,
    fetch_ncpa_events,
    fetch_ncpa_signals,
    fetch_tqpac_signals,
)


FetchEventsFn = Callable[[date], Iterable[dict[str, Any]]]
FetchSignalsFn = Callable[[], Iterable[dict[str, Any]]]


@dataclass(frozen=True)
class ConnectorDefinition(SourceTarget):
    fetch_events: FetchEventsFn | None = None
    fetch_signals: FetchSignalsFn | None = None


EVENT_FETCHERS: dict[str, FetchEventsFn] = {
    "ncpa_official": fetch_ncpa_events,
    "bjry_official": fetch_bjry_events,
}

SIGNAL_FETCHERS: dict[str, FetchSignalsFn] = {
    "ncpa_official": fetch_ncpa_signals,
    "bjry_official": fetch_bjry_signals,
    "tqpac_official": fetch_tqpac_signals,
}

CONNECTORS: tuple[ConnectorDefinition, ...] = tuple(
    ConnectorDefinition(
        **asdict(target),
        fetch_events=EVENT_FETCHERS.get(target.key),
        fetch_signals=SIGNAL_FETCHERS.get(target.key),
    )
    for target in SOURCE_TARGETS
)


def get_event_connectors() -> list[ConnectorDefinition]:
    return [connector for connector in CONNECTORS if connector.fetch_events]


def get_signal_connectors() -> list[ConnectorDefinition]:
    return [connector for connector in CONNECTORS if connector.fetch_signals]


def get_source_options() -> list[dict[str, Any]]:
    options = [dict(item) for item in SOURCE_OPTIONS]
    seen_keys = {item["key"] for item in options}
    for connector in CONNECTORS:
        source_key = connector.source_key or connector.key
        if source_key in seen_keys:
            continue
        options.append(
            {
                "key": source_key,
                "label": connector.label.replace("官网", "").replace("平台", ""),
                "kind": connector.kind,
                "city": connector.city,
                "province": connector.province,
            }
        )
        seen_keys.add(source_key)
    return options


def get_connector_catalog() -> list[dict[str, Any]]:
    return [
        {
            "key": connector.key,
            "label": connector.label,
            "kind": connector.kind,
            "city": connector.city,
            "province": connector.province,
            "source_key": connector.source_key or connector.key,
            "rollout_stage": connector.rollout_stage,
            "status": connector.status,
            "priority": connector.priority,
            "has_event_fetch": connector.fetch_events is not None,
            "has_signal_fetch": connector.fetch_signals is not None,
        }
        for connector in CONNECTORS
    ]
