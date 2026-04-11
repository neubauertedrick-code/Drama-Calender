from __future__ import annotations

import tempfile
import unittest
from datetime import date, datetime
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from backend.app.database import Base, get_db
from backend.app.models import Event, Show, Source
from backend.app.routers import calendar, meta, shows
from ingestion.connectors import get_connector_catalog
from ingestion.pipeline import enrich_events


def build_show_payload(
    *,
    show_id: str,
    title: str,
    short_title: str,
    category: str,
    city: str,
    district: str,
    venue_name: str,
    cast_text: str,
    next_event_date: date,
    next_event_time: str,
    source_key: str = "damai",
    source_label: str = "Damai",
) -> dict[str, object]:
    return {
        "id": show_id,
        "title": title,
        "short_title": short_title,
        "genre": category,
        "category": category,
        "source": source_label,
        "source_key": source_key,
        "connector_key": f"{source_key}-web",
        "connector_kind": "ticketing",
        "city": city,
        "district": district,
        "venue_name": venue_name,
        "poster_url": f"https://example.com/{show_id}.jpg",
        "detail_url": f"https://example.com/shows/{show_id}",
        "booking_url": f"https://example.com/booking/{show_id}",
        "cast_text": cast_text,
        "next_event_at": f"{next_event_date.isoformat()}T{next_event_time}:00",
        "next_event_date": next_event_date.isoformat(),
        "next_event_time": next_event_time,
        "next_event_label": f"{next_event_date.isoformat()} {next_event_time}",
        "price_summary": "280-880 RMB",
        "status_summary": "售票中",
        "venue_summary": f"{city} · {venue_name}",
        "event_count": 1,
        "platform_count": 1,
        "available_platforms": [source_label],
        "has_new_event": False,
        "is_new_show": False,
        "latest_change_at": "",
        "latest_change_summary": "",
        "change_count": 0,
        "recent_change_summaries": [],
    }


def build_event_payload(
    *,
    event_id: str,
    show_payload: dict[str, object],
    event_date: date,
    event_time: str,
    status: str = "售票中",
) -> dict[str, object]:
    return {
        "id": event_id,
        "show_id": show_payload["id"],
        "title": show_payload["title"],
        "short_title": show_payload["short_title"],
        "genre": show_payload["genre"],
        "category": show_payload["category"],
        "source": show_payload["source"],
        "source_key": show_payload["source_key"],
        "connector_key": show_payload["connector_key"],
        "connector_kind": show_payload["connector_kind"],
        "city": show_payload["city"],
        "district": show_payload["district"],
        "venue": show_payload["venue_name"],
        "venue_name": show_payload["venue_name"],
        "date": event_date.isoformat(),
        "time": event_time,
        "time_label": event_time,
        "starts_at": f"{event_date.isoformat()}T{event_time}:00",
        "status": status,
        "price": "280-880 RMB",
        "booking_url": show_payload["booking_url"],
        "detail_url": show_payload["detail_url"],
        "poster_url": show_payload["poster_url"],
        "description": f"{show_payload['short_title']} performance",
        "raw_time_desc": f"{event_time}-22:00",
        "source_reference": f"SRC-{event_id}",
        "cast_text": show_payload["cast_text"],
        "is_new": False,
        "is_new_show": False,
    }


class SearchFilterApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory()
        database_path = Path(self.temp_dir.name) / "search-filters.db"
        engine = create_engine(f"sqlite:///{database_path.as_posix()}", future=True, connect_args={"check_same_thread": False})
        self.engine = engine
        self.session_factory = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False, class_=Session)
        Base.metadata.create_all(bind=engine)

        app = FastAPI()
        app.include_router(meta.router, prefix="/api")
        app.include_router(calendar.router, prefix="/api")
        app.include_router(shows.router, prefix="/api")

        def override_get_db():
            db = self.session_factory()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_get_db
        self.app = app
        self.client = TestClient(app)
        self.seed_database()

    def tearDown(self) -> None:
        self.client.close()
        self.app.dependency_overrides.clear()
        self.engine.dispose()
        self.temp_dir.cleanup()

    def seed_database(self) -> None:
        hamlet_show = build_show_payload(
            show_id="hamlet-beijing",
            title="Hamlet in Beijing",
            short_title="Hamlet",
            category="话剧",
            city="北京",
            district="东城区",
            venue_name="首都剧场",
            cast_text="Alice Wang / Bob Chen",
            next_event_date=date(2026, 4, 12),
            next_event_time="19:30",
        )
        cherry_show = build_show_payload(
            show_id="cherry-orchard-beijing",
            title="The Cherry Orchard",
            short_title="Cherry Orchard",
            category="话剧",
            city="北京",
            district="西城区",
            venue_name="保利剧院",
            cast_text="张雨绮 / 李一桐",
            next_event_date=date(2026, 4, 16),
            next_event_time="20:00",
        )
        phantom_show = build_show_payload(
            show_id="phantom-shanghai",
            title="The Phantom of the Opera",
            short_title="Phantom",
            category="音乐剧",
            city="上海",
            district="黄浦区",
            venue_name="上海大剧院",
            cast_text="Li Wei / Anna Green",
            next_event_date=date(2026, 4, 18),
            next_event_time="19:30",
            source_key="maoyan",
            source_label="Maoyan",
        )
        river_show = build_show_payload(
            show_id="river-and-moonlight",
            title="River and Moonlight",
            short_title="River",
            category="音乐现场",
            city="广州",
            district="天河区",
            venue_name="广州大剧院",
            cast_text="Qin Lang / 周若宁",
            next_event_date=date(2026, 5, 3),
            next_event_time="14:30",
        )

        rows = [
            Source(
                key="damai",
                label="Damai",
                connector_kind="ticketing",
                city="全国",
                raw_payload={"key": "damai", "label": "Damai", "kind": "ticketing", "city": "全国", "province": "全国"},
            ),
            Source(
                key="maoyan",
                label="Maoyan",
                connector_kind="ticketing",
                city="全国",
                raw_payload={"key": "maoyan", "label": "Maoyan", "kind": "ticketing", "city": "全国", "province": "全国"},
            ),
            Show(
                id=hamlet_show["id"],
                source_key="damai",
                connector_key="damai-web",
                connector_kind="ticketing",
                title=hamlet_show["title"],
                short_title=hamlet_show["short_title"],
                genre=hamlet_show["genre"],
                category=hamlet_show["category"],
                source="Damai",
                city="北京",
                district=hamlet_show["district"],
                venue_name=hamlet_show["venue_name"],
                poster_url=hamlet_show["poster_url"],
                detail_url=hamlet_show["detail_url"],
                booking_url=hamlet_show["booking_url"],
                cast_text=hamlet_show["cast_text"],
                next_event_at=datetime.fromisoformat("2026-04-12T19:30:00"),
                next_event_date=date(2026, 4, 12),
                next_event_time="19:30",
                next_event_label="2026-04-12 19:30",
                price_summary="280-880 RMB",
                status_summary="售票中",
                venue_summary=hamlet_show["venue_name"],
                event_count=2,
                has_new_event=False,
                is_new_show=False,
                latest_change_summary="",
                change_count=0,
                raw_payload=hamlet_show,
            ),
            Show(
                id=cherry_show["id"],
                source_key="damai",
                connector_key="damai-web",
                connector_kind="ticketing",
                title=cherry_show["title"],
                short_title=cherry_show["short_title"],
                genre=cherry_show["genre"],
                category=cherry_show["category"],
                source="Damai",
                city="北京",
                district=cherry_show["district"],
                venue_name=cherry_show["venue_name"],
                poster_url=cherry_show["poster_url"],
                detail_url=cherry_show["detail_url"],
                booking_url=cherry_show["booking_url"],
                cast_text=cherry_show["cast_text"],
                next_event_at=datetime.fromisoformat("2026-04-16T20:00:00"),
                next_event_date=date(2026, 4, 16),
                next_event_time="20:00",
                next_event_label="2026-04-16 20:00",
                price_summary="280-680 RMB",
                status_summary="售票中",
                venue_summary=cherry_show["venue_name"],
                event_count=1,
                has_new_event=False,
                is_new_show=False,
                latest_change_summary="",
                change_count=0,
                raw_payload=cherry_show,
            ),
            Show(
                id=phantom_show["id"],
                source_key="maoyan",
                connector_key="maoyan-web",
                connector_kind="ticketing",
                title=phantom_show["title"],
                short_title=phantom_show["short_title"],
                genre=phantom_show["genre"],
                category=phantom_show["category"],
                source="Maoyan",
                city="上海",
                district=phantom_show["district"],
                venue_name=phantom_show["venue_name"],
                poster_url=phantom_show["poster_url"],
                detail_url=phantom_show["detail_url"],
                booking_url=phantom_show["booking_url"],
                cast_text=phantom_show["cast_text"],
                next_event_at=datetime.fromisoformat("2026-04-18T19:30:00"),
                next_event_date=date(2026, 4, 18),
                next_event_time="19:30",
                next_event_label="2026-04-18 19:30",
                price_summary="480-1280 RMB",
                status_summary="售票中",
                venue_summary=phantom_show["venue_name"],
                event_count=1,
                has_new_event=False,
                is_new_show=False,
                latest_change_summary="",
                change_count=0,
                raw_payload=phantom_show,
            ),
            Show(
                id=river_show["id"],
                source_key="damai",
                connector_key="damai-web",
                connector_kind="ticketing",
                title=river_show["title"],
                short_title=river_show["short_title"],
                genre=river_show["genre"],
                category=river_show["category"],
                source="Damai",
                city="广州",
                district=river_show["district"],
                venue_name=river_show["venue_name"],
                poster_url=river_show["poster_url"],
                detail_url=river_show["detail_url"],
                booking_url=river_show["booking_url"],
                cast_text=river_show["cast_text"],
                next_event_at=datetime.fromisoformat("2026-05-03T14:30:00"),
                next_event_date=date(2026, 5, 3),
                next_event_time="14:30",
                next_event_label="2026-05-03 14:30",
                price_summary="480-1080 RMB",
                status_summary="售票中",
                venue_summary=river_show["venue_name"],
                event_count=1,
                has_new_event=False,
                is_new_show=False,
                latest_change_summary="",
                change_count=0,
                raw_payload=river_show,
            ),
            Event(
                id="event-hamlet-apr-12",
                show_id="hamlet-beijing",
                source_key="damai",
                connector_key="damai-web",
                connector_kind="ticketing",
                title="Hamlet in Beijing",
                genre="话剧",
                category="话剧",
                source="Damai",
                city="北京",
                district="东城区",
                venue="首都剧场",
                venue_name="首都剧场",
                event_date=date(2026, 4, 12),
                event_time="19:30",
                starts_at=datetime.fromisoformat("2026-04-12T19:30:00"),
                time_label="19:30",
                status="售票中",
                price="280-880 RMB",
                booking_url="https://example.com/booking/hamlet-beijing",
                detail_url="https://example.com/shows/hamlet-beijing",
                poster_url="https://example.com/hamlet-beijing.jpg",
                description="Hamlet performance",
                raw_time_desc="19:30-22:00",
                source_reference="SRC-event-hamlet-apr-12",
                short_title="Hamlet",
                cast_text="Alice Wang / Bob Chen",
                is_new=False,
                is_new_show=False,
                raw_payload=build_event_payload(
                    event_id="event-hamlet-apr-12",
                    show_payload=hamlet_show,
                    event_date=date(2026, 4, 12),
                    event_time="19:30",
                ),
            ),
            Event(
                id="event-hamlet-apr-20",
                show_id="hamlet-beijing",
                source_key="damai",
                connector_key="damai-web",
                connector_kind="ticketing",
                title="Hamlet in Beijing",
                genre="话剧",
                category="话剧",
                source="Damai",
                city="北京",
                district="东城区",
                venue="首都剧场",
                venue_name="首都剧场",
                event_date=date(2026, 4, 20),
                event_time="14:00",
                starts_at=datetime.fromisoformat("2026-04-20T14:00:00"),
                time_label="14:00",
                status="售票中",
                price="280-880 RMB",
                booking_url="https://example.com/booking/hamlet-beijing",
                detail_url="https://example.com/shows/hamlet-beijing",
                poster_url="https://example.com/hamlet-beijing.jpg",
                description="Hamlet performance",
                raw_time_desc="14:00-16:30",
                source_reference="SRC-event-hamlet-apr-20",
                short_title="Hamlet",
                cast_text="Alice Wang / Bob Chen",
                is_new=False,
                is_new_show=False,
                raw_payload=build_event_payload(
                    event_id="event-hamlet-apr-20",
                    show_payload=hamlet_show,
                    event_date=date(2026, 4, 20),
                    event_time="14:00",
                ),
            ),
            Event(
                id="event-cherry-apr-16",
                show_id="cherry-orchard-beijing",
                source_key="damai",
                connector_key="damai-web",
                connector_kind="ticketing",
                title="The Cherry Orchard",
                genre="话剧",
                category="话剧",
                source="Damai",
                city="北京",
                district="西城区",
                venue="保利剧院",
                venue_name="保利剧院",
                event_date=date(2026, 4, 16),
                event_time="20:00",
                starts_at=datetime.fromisoformat("2026-04-16T20:00:00"),
                time_label="20:00",
                status="售票中",
                price="280-680 RMB",
                booking_url="https://example.com/booking/cherry-orchard-beijing",
                detail_url="https://example.com/shows/cherry-orchard-beijing",
                poster_url="https://example.com/cherry-orchard-beijing.jpg",
                description="Cherry Orchard performance",
                raw_time_desc="20:00-22:20",
                source_reference="SRC-event-cherry-apr-16",
                short_title="Cherry Orchard",
                cast_text="张雨绮 / 李一桐",
                is_new=False,
                is_new_show=False,
                raw_payload=build_event_payload(
                    event_id="event-cherry-apr-16",
                    show_payload=cherry_show,
                    event_date=date(2026, 4, 16),
                    event_time="20:00",
                ),
            ),
            Event(
                id="event-phantom-apr-18",
                show_id="phantom-shanghai",
                source_key="maoyan",
                connector_key="maoyan-web",
                connector_kind="ticketing",
                title="The Phantom of the Opera",
                genre="音乐剧",
                category="音乐剧",
                source="Maoyan",
                city="上海",
                district="黄浦区",
                venue="上海大剧院",
                venue_name="上海大剧院",
                event_date=date(2026, 4, 18),
                event_time="19:30",
                starts_at=datetime.fromisoformat("2026-04-18T19:30:00"),
                time_label="19:30",
                status="售票中",
                price="480-1280 RMB",
                booking_url="https://example.com/booking/phantom-shanghai",
                detail_url="https://example.com/shows/phantom-shanghai",
                poster_url="https://example.com/phantom-shanghai.jpg",
                description="Phantom performance",
                raw_time_desc="19:30-22:20",
                source_reference="SRC-event-phantom-apr-18",
                short_title="Phantom",
                cast_text="Li Wei / Anna Green",
                is_new=False,
                is_new_show=False,
                raw_payload=build_event_payload(
                    event_id="event-phantom-apr-18",
                    show_payload=phantom_show,
                    event_date=date(2026, 4, 18),
                    event_time="19:30",
                ),
            ),
            Event(
                id="event-river-may-03",
                show_id="river-and-moonlight",
                source_key="damai",
                connector_key="damai-web",
                connector_kind="ticketing",
                title="River and Moonlight",
                genre="音乐现场",
                category="音乐现场",
                source="Damai",
                city="广州",
                district="天河区",
                venue="广州大剧院",
                venue_name="广州大剧院",
                event_date=date(2026, 5, 3),
                event_time="14:30",
                starts_at=datetime.fromisoformat("2026-05-03T14:30:00"),
                time_label="14:30",
                status="售票中",
                price="480-1080 RMB",
                booking_url="https://example.com/booking/river-and-moonlight",
                detail_url="https://example.com/shows/river-and-moonlight",
                poster_url="https://example.com/river-and-moonlight.jpg",
                description="River performance",
                raw_time_desc="14:30-17:00",
                source_reference="SRC-event-river-may-03",
                short_title="River",
                cast_text="Qin Lang / 周若宁",
                is_new=False,
                is_new_show=False,
                raw_payload=build_event_payload(
                    event_id="event-river-may-03",
                    show_payload=river_show,
                    event_date=date(2026, 5, 3),
                    event_time="14:30",
                ),
            ),
        ]

        with self.session_factory() as session:
            session.add_all(rows)
            session.commit()

    def test_meta_returns_cities_from_nationwide_skeleton(self) -> None:
        response = self.client.get("/api/meta")

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertIn("北京", payload["cities"])
        self.assertIn("上海", payload["cities"])
        self.assertIn("广州", payload["cities"])

    def test_connector_catalog_contains_first_national_rollout_pack(self) -> None:
        catalog = {item["key"]: item for item in get_connector_catalog()}

        self.assertEqual(catalog["damai_platform"]["status"], "planned")
        self.assertEqual(catalog["maoyan_platform"]["status"], "planned")
        self.assertEqual(catalog["shanghai_grand_theatre_official"]["city"], "上海")
        self.assertEqual(catalog["guangzhou_opera_house_official"]["province"], "广东省")

    def test_calendar_city_filter_limits_events_and_day_summaries(self) -> None:
        response = self.client.get("/api/calendar", params={"month": "2026-04", "city": "上海"})

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["selected_city"], "上海")
        self.assertEqual(sorted(payload["events_by_date"].keys()), ["2026-04-18"])
        self.assertEqual([item["date"] for item in payload["day_summaries"]], ["2026-04-18"])
        self.assertTrue(all(event["city"] == "上海" for events in payload["events_by_date"].values() for event in events))

    def test_calendar_show_query_filters_events_and_day_summaries(self) -> None:
        response = self.client.get("/api/calendar", params={"month": "2026-04", "show_query": "hamlet"})

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(sorted(payload["events_by_date"].keys()), ["2026-04-12", "2026-04-20"])
        self.assertEqual([item["date"] for item in payload["day_summaries"]], ["2026-04-12", "2026-04-20"])
        self.assertTrue(all("Hamlet" in event["short_title"] for events in payload["events_by_date"].values() for event in events))

    def test_calendar_actor_query_filters_using_chinese_substring(self) -> None:
        response = self.client.get("/api/calendar", params={"month": "2026-04", "actor_query": "张雨"})

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(list(payload["events_by_date"].keys()), ["2026-04-16"])
        self.assertEqual(payload["day_summaries"][0]["event_count"], 1)
        self.assertEqual(payload["events_by_date"]["2026-04-16"][0]["short_title"], "Cherry Orchard")

    def test_calendar_combined_show_and_actor_query_uses_and_logic(self) -> None:
        response = self.client.get(
            "/api/calendar",
            params={"month": "2026-04", "show_query": "hamlet", "actor_query": "张雨"},
        )

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["events_by_date"], {})
        self.assertEqual(payload["day_summaries"], [])

    def test_shows_show_query_respects_case_insensitive_match_and_month_scope(self) -> None:
        april_response = self.client.get("/api/shows", params={"month": "2026-04", "show_query": "HAM"})
        may_response = self.client.get("/api/shows", params={"month": "2026-05", "show_query": "HAM"})

        self.assertEqual(april_response.status_code, 200)
        self.assertEqual([show["short_title"] for show in april_response.json()["shows"]], ["Hamlet"])
        self.assertEqual(may_response.status_code, 200)
        self.assertEqual(may_response.json()["shows"], [])

    def test_shows_actor_query_respects_month_scope_and_city(self) -> None:
        response = self.client.get("/api/shows", params={"month": "2026-04", "city": "上海", "actor_query": "Anna"})

        self.assertEqual(response.status_code, 200)
        self.assertEqual([show["short_title"] for show in response.json()["shows"]], ["Phantom"])

    def test_shows_combined_city_show_and_actor_query_use_and_logic(self) -> None:
        response = self.client.get(
            "/api/shows",
            params={"month": "2026-04", "city": "上海", "show_query": "phantom", "actor_query": "Li Wei"},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual([show["short_title"] for show in response.json()["shows"]], ["Phantom"])

    def test_blank_text_queries_are_ignored(self) -> None:
        response = self.client.get("/api/calendar", params={"month": "2026-04", "show_query": "   ", "actor_query": "　"})

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(sorted(payload["events_by_date"].keys()), ["2026-04-12", "2026-04-16", "2026-04-18", "2026-04-20"])
        self.assertEqual(sum(item["event_count"] for item in payload["day_summaries"]), 4)

    def test_enrich_events_keeps_non_beijing_city_and_only_infers_beijing_districts(self) -> None:
        raw_events = [
            {
                "id": "event-shanghai",
                "title": "Shanghai Preview",
                "date": "2026-04-12",
                "time": "19:30",
                "venue_name": "上海大剧院",
                "city": "上海",
                "source": "Maoyan",
                "source_key": "maoyan",
                "connector_kind": "ticketing",
            },
            {
                "id": "event-beijing",
                "title": "Beijing Preview",
                "date": "2026-04-12",
                "time": "19:30",
                "venue_name": "国家大剧院",
                "city": "北京",
                "source": "Damai",
                "source_key": "damai",
                "connector_kind": "ticketing",
            },
        ]

        enrich_events(raw_events)

        self.assertEqual(raw_events[0]["city"], "上海")
        self.assertEqual(raw_events[0]["district"], "")
        self.assertEqual(raw_events[1]["city"], "北京")
        self.assertEqual(raw_events[1]["district"], "西城区")


if __name__ == "__main__":
    unittest.main()
