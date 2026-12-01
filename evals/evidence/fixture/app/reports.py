import os
from datetime import datetime
from zoneinfo import ZoneInfo

from app import users

REPORT_TZ = ZoneInfo(os.environ.get("TALLY_REPORT_TZ", "UTC"))


def owner_line(user_id: int) -> str:
    user = users.get_user(user_id)
    stamp = datetime.now(REPORT_TZ).strftime("%Y-%m-%d %H:%M")
    return f"{stamp} Owner: {user.name if user else 'unknown'}"
