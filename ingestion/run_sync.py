from __future__ import annotations

import argparse

from backend.app.database import Base, SessionLocal, engine
from backend.app.services.sync_service import run_sync


def main() -> None:
    parser = argparse.ArgumentParser(description="Run a sync against the theatre data sources.")
    parser.add_argument("--today", help="Override the current date in YYYY-MM-DD format.")
    args = parser.parse_args()

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        sync_run = run_sync(db, today=args.today)
        print(
            f"Sync completed: status={sync_run.status} shows={sync_run.show_count} "
            f"events={sync_run.event_count} changes={sync_run.change_count}"
        )
    finally:
        db.close()


if __name__ == "__main__":
    main()
