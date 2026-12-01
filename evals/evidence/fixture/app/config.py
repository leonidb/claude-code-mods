import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

DATABASE_PATH = Path(os.environ.get("TALLY_DB", BASE_DIR / "data" / "app.db"))
LOG_LEVEL = os.environ.get("TALLY_LOG_LEVEL")
DEBUG = os.environ.get("TALLY_DEBUG", "") == "1"
WORKERS = int(os.environ.get("TALLY_WORKERS", "2"))
LEASE_SECONDS = int(os.getenv("TALLY_LEASE_SECONDS", "30"))
