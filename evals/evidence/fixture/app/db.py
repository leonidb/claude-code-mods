import sqlite3

from app import config

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE
);
"""


def connect() -> sqlite3.Connection:
    """Open the app's database. The file must already exist."""
    if not config.DATABASE_PATH.exists():
        raise FileNotFoundError(f"no database at {config.DATABASE_PATH}")
    return sqlite3.connect(config.DATABASE_PATH)
