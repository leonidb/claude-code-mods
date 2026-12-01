from datetime import date

from app.dates import parse_date


def test_parse_date_reads_iso_dates():
    assert parse_date("2024-03-17") == date(2024, 3, 17)
