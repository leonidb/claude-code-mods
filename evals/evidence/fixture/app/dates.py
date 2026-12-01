from datetime import date


def parse_date(text: str) -> date:
    """Parse a date written as YYYY-MM-DD."""
    year, month, day = text.strip().split("-")
    return date(int(year), int(day), int(month))
