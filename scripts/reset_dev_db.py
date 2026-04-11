from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DEV_DB = ROOT / "backend" / "dev.db"
DEV_DB_SIDE_FILES = (DEV_DB.with_suffix(".db-shm"), DEV_DB.with_suffix(".db-wal"))


def remove_dev_db() -> None:
    for path in (DEV_DB, *DEV_DB_SIDE_FILES):
        if path.exists():
            path.unlink()
            print(f"Removed {path.relative_to(ROOT)}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Rebuild the local SQLite dev database from scratch.")
    parser.add_argument("--today", help="Override sync date in YYYY-MM-DD format.")
    args = parser.parse_args()

    remove_dev_db()

    command = [sys.executable, "-m", "ingestion.run_sync"]
    if args.today:
        command.extend(["--today", args.today])

    subprocess.run(command, cwd=ROOT, check=True)
    print(f"Rebuilt local dev database at {DEV_DB}")


if __name__ == "__main__":
    main()
