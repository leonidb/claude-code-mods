from dataclasses import dataclass

from app.db import connect


@dataclass
class User:
    id: int
    name: str
    email: str


def get_user(user_id: int) -> User | None:
    with connect() as conn:
        row = conn.execute(
            "SELECT id, name, email FROM users WHERE id = ?", (user_id,)
        ).fetchone()
    return User(*row) if row else None
