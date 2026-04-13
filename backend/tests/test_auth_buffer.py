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
from backend.app.routers import auth, buffer, calendar, me, shows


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
) -> dict[str, object]:
    return {
        "id": show_id,
        "title": title,
        "short_title": short_title,
        "genre": category,
        "category": category,
        "source": "Damai",
        "source_key": "damai",
        "connector_key": "damai-web",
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
        "venue_summary": venue_name,
        "event_count": 1,
        "platform_count": 1,
        "available_platforms": ["Damai"],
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
        "status": "售票中",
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


class AuthBufferApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory()
        database_path = Path(self.temp_dir.name) / "auth-buffer.db"
        engine = create_engine(f"sqlite:///{database_path.as_posix()}", future=True, connect_args={"check_same_thread": False})
        self.engine = engine
        self.session_factory = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False, class_=Session)
        Base.metadata.create_all(bind=engine)

        app = FastAPI()
        app.include_router(auth.router, prefix="/api")
        app.include_router(me.router, prefix="/api")
        app.include_router(buffer.router, prefix="/api")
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
            venue_name="Capital Theatre",
            cast_text="Alice Wang / Bob Chen",
            next_event_date=date(2026, 4, 12),
            next_event_time="19:30",
        )
        cherry_show = build_show_payload(
            show_id="cherry-orchard",
            title="The Cherry Orchard",
            short_title="Cherry Orchard",
            category="话剧",
            city="北京",
            district="西城区",
            venue_name="Poly Theatre",
            cast_text="Zhang Yu / Li Yi",
            next_event_date=date(2026, 5, 2),
            next_event_time="20:00",
        )

        rows = [
            Source(
                key="damai",
                label="Damai",
                connector_kind="ticketing",
                city="全国",
                raw_payload={"key": "damai", "label": "Damai", "kind": "ticketing", "city": "全国", "province": "全国"},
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
                event_count=1,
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
                next_event_at=datetime.fromisoformat("2026-05-02T20:00:00"),
                next_event_date=date(2026, 5, 2),
                next_event_time="20:00",
                next_event_label="2026-05-02 20:00",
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
                venue="Capital Theatre",
                venue_name="Capital Theatre",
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
                id="event-cherry-may-02",
                show_id="cherry-orchard",
                source_key="damai",
                connector_key="damai-web",
                connector_kind="ticketing",
                title="The Cherry Orchard",
                genre="话剧",
                category="话剧",
                source="Damai",
                city="北京",
                district="西城区",
                venue="Poly Theatre",
                venue_name="Poly Theatre",
                event_date=date(2026, 5, 2),
                event_time="20:00",
                starts_at=datetime.fromisoformat("2026-05-02T20:00:00"),
                time_label="20:00",
                status="售票中",
                price="280-680 RMB",
                booking_url="https://example.com/booking/cherry-orchard",
                detail_url="https://example.com/shows/cherry-orchard",
                poster_url="https://example.com/cherry-orchard.jpg",
                description="Cherry performance",
                raw_time_desc="20:00-22:10",
                source_reference="SRC-event-cherry-may-02",
                short_title="Cherry Orchard",
                cast_text="Zhang Yu / Li Yi",
                is_new=False,
                is_new_show=False,
                raw_payload=build_event_payload(
                    event_id="event-cherry-may-02",
                    show_payload=cherry_show,
                    event_date=date(2026, 5, 2),
                    event_time="20:00",
                ),
            ),
        ]

        with self.session_factory() as session:
            session.add_all(rows)
            session.commit()

    def register_and_get_auth_header(self) -> dict[str, str]:
        response = self.client.post(
            "/api/auth/register",
            json={"email": "tester@example.com", "password": "password123"},
        )
        self.assertEqual(response.status_code, 201)
        token = response.json()["access_token"]
        return {"Authorization": f"Bearer {token}"}

    def test_register_login_and_me(self) -> None:
        register_response = self.client.post(
            "/api/auth/register",
            json={"email": "tester@example.com", "password": "password123"},
        )
        self.assertEqual(register_response.status_code, 201)
        self.assertEqual(register_response.json()["user"]["email"], "tester@example.com")

        duplicate_response = self.client.post(
            "/api/auth/register",
            json={"email": "tester@example.com", "password": "password123"},
        )
        self.assertEqual(duplicate_response.status_code, 409)

        login_response = self.client.post(
            "/api/auth/login",
            json={"email": "tester@example.com", "password": "password123"},
        )
        self.assertEqual(login_response.status_code, 200)

        bad_login = self.client.post(
            "/api/auth/login",
            json={"email": "tester@example.com", "password": "wrongpass"},
        )
        self.assertEqual(bad_login.status_code, 401)

        auth_header = {"Authorization": f"Bearer {login_response.json()['access_token']}"}
        me_response = self.client.get("/api/auth/me", headers=auth_header)
        self.assertEqual(me_response.status_code, 200)
        self.assertEqual(me_response.json()["email"], "tester@example.com")

    def test_private_routes_require_authentication(self) -> None:
        self.assertEqual(self.client.get("/api/me/event-selections").status_code, 401)
        self.assertEqual(self.client.post("/api/buffer/drafts", json={"raw_text": "test"}).status_code, 401)
        self.assertEqual(self.client.patch("/api/me/settings", json={}).status_code, 401)

    def test_buffer_parse_edit_import_and_selection_filters(self) -> None:
        auth_header = self.register_and_get_auth_header()

        draft_response = self.client.post(
            "/api/buffer/drafts",
            headers=auth_header,
            json={
                "raw_text": "\n".join(
                    [
                        "Hamlet 2026-04-12 19:30 @ Capital Theatre cast: Alice Wang / Bob Chen",
                        "Cherry Orchard 2026-05-02 20:00 @ Poly Theatre cast: Zhang Yu / Li Yi",
                        "Secret Night 2026-05-06 19:45 @ Hidden Hall cast: Mystery Star",
                        "Broken row without date",
                    ]
                )
            },
        )
        self.assertEqual(draft_response.status_code, 200)
        draft_payload = draft_response.json()
        self.assertEqual(draft_payload["parse_status"], "needs_review")
        self.assertEqual(len(draft_payload["rows"]), 4)
        self.assertEqual(draft_payload["rows"][0]["match_status"], "matched")
        self.assertEqual(draft_payload["rows"][1]["match_status"], "matched")
        self.assertEqual(draft_payload["rows"][2]["match_status"], "unmatched")
        self.assertEqual(draft_payload["rows"][3]["match_status"], "invalid")

        unmatched_row_id = draft_payload["rows"][2]["id"]
        patch_response = self.client.patch(
            f"/api/buffer/drafts/{draft_payload['id']}",
            headers=auth_header,
            json={
                "rows": [
                    {
                        "id": unmatched_row_id,
                        "normalized_time": "20:15",
                        "notes": "Keep as personal event",
                    }
                ]
            },
        )
        self.assertEqual(patch_response.status_code, 200)
        patched_row = next(row for row in patch_response.json()["rows"] if row["id"] == unmatched_row_id)
        self.assertEqual(patched_row["normalized_time"], "20:15")
        self.assertEqual(patched_row["notes"], "Keep as personal event")
        self.assertEqual(patched_row["match_status"], "unmatched")

        import_response = self.client.post(
            f"/api/buffer/drafts/{draft_payload['id']}/import",
            headers=auth_header,
            json={"row_ids": [draft_payload["rows"][0]["id"], unmatched_row_id], "status": "watch"},
        )
        self.assertEqual(import_response.status_code, 200)
        self.assertEqual(import_response.json()["imported_count"], 2)

        selections_response = self.client.get("/api/me/event-selections", headers=auth_header)
        self.assertEqual(selections_response.status_code, 200)
        selections = selections_response.json()["selections"]
        self.assertEqual(len(selections), 2)
        matched = next(item for item in selections if item["canonical_event_id"] == "event-hamlet-apr-12")
        unmatched = next(item for item in selections if item["canonical_event_id"] is None)
        self.assertEqual(matched["status"], "watch")
        self.assertEqual(unmatched["title_snapshot"], "Secret Night")

        update_response = self.client.patch(
            f"/api/me/event-selections/{matched['id']}",
            headers=auth_header,
            json={"status": "bought"},
        )
        self.assertEqual(update_response.status_code, 200)
        self.assertEqual(update_response.json()["status"], "bought")

        april_response = self.client.get("/api/me/event-selections", headers=auth_header, params={"month": "2026-04"})
        self.assertEqual(april_response.status_code, 200)
        self.assertEqual(len(april_response.json()["selections"]), 1)

        bought_response = self.client.get("/api/me/event-selections", headers=auth_header, params={"status": "bought"})
        self.assertEqual(bought_response.status_code, 200)
        self.assertEqual(len(bought_response.json()["selections"]), 1)
        self.assertEqual(bought_response.json()["selections"][0]["canonical_event_id"], "event-hamlet-apr-12")

    def test_me_settings_update(self) -> None:
        auth_header = self.register_and_get_auth_header()
        response = self.client.patch(
            "/api/me/settings",
            headers=auth_header,
            json={
                "theme_id": "grand-stage",
                "preferences": {
                    "home_district": "东城区",
                    "preferred_districts": ["东城区", "西城区"],
                    "followed_people": ["Alice Wang", "Bob Chen"],
                    "preferred_categories": ["话剧"],
                },
            },
        )
        self.assertEqual(response.status_code, 200)
        user = response.json()["user"]
        self.assertEqual(user["theme_id"], "grand-stage")
        self.assertEqual(user["preferences"]["home_district"], "东城区")
        self.assertEqual(user["preferences"]["followed_people"], ["Alice Wang", "Bob Chen"])


if __name__ == "__main__":
    unittest.main()
