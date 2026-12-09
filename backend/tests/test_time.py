from datetime import UTC, datetime

import pytest

from app.timeutil import iso_z, parse_utc


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("2026-12-09T18:08:00", datetime(2026, 12, 9, 18, 8, tzinfo=UTC)),
        ("2026-12-09T18:08:00Z", datetime(2026, 12, 9, 18, 8, tzinfo=UTC)),
        ("2026-12-09 05:08:31.180", datetime(2026, 12, 9, 5, 8, 31, 180000, tzinfo=UTC)),
        ("2026 Dec 09 0508 UTC", datetime(2026, 12, 9, 5, 8, tzinfo=UTC)),
        ("2024 May 11 0030 UTC", datetime(2024, 5, 11, 0, 30, tzinfo=UTC)),
        ("2024 may 1 2359 UTC", datetime(2024, 5, 1, 23, 59, tzinfo=UTC)),
        ("2026-12-09T23:08:00+05:00", datetime(2026, 12, 9, 18, 8, tzinfo=UTC)),
    ],
)
def test_parse_utc(raw, expected):
    assert parse_utc(raw) == expected


@pytest.mark.parametrize("raw", [None, "", "not a date", "2026 Foo 09 0508 UTC", "2026 Feb 31 0000 UTC"])
def test_parse_utc_rejects(raw):
    assert parse_utc(raw) is None


def test_naive_is_utc_not_local():
    assert parse_utc("2026-01-01T00:00:00").utcoffset().total_seconds() == 0


def test_iso_z():
    assert iso_z(datetime(2024, 5, 10, 17, 0, tzinfo=UTC)) == "2024-05-10T17:00:00Z"
