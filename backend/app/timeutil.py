"""UTC parsing for every timestamp format NOAA SWPC emits. Everything returned is tz-aware UTC."""

from __future__ import annotations

import re
from datetime import UTC, datetime

_MONTHS = {m: i for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], start=1
)}

# "2026 Dec 09 0508 UTC" (alert message bodies, text products)
_NOAA_TEXT = re.compile(r"^\s*(\d{4})\s+([A-Za-z]{3})\s+(\d{1,2})\s+(\d{2}):?(\d{2})\s*(?:UTC?|Z)?\s*$")


def parse_utc(value: object) -> datetime | None:
    """Parse a NOAA timestamp into aware UTC. Returns None for anything unparseable.

    Accepted: ISO with or without 'Z'/offset/fraction, space separator ("2026-12-09 05:08:31.180"),
    and the text form used inside alert messages ("2026 Dec 09 0508 UTC"). Naive values are UTC
    by NOAA convention; they are never treated as local time.
    """
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)
    s = str(value).strip()
    if not s:
        return None
    m = _NOAA_TEXT.match(s)
    if m:
        year, mon, day, hh, mm = m.groups()
        month = _MONTHS.get(mon.lower())
        if month is None:
            return None
        try:
            return datetime(int(year), month, int(day), int(hh), int(mm), tzinfo=UTC)
        except ValueError:
            return None
    s = s.replace(" UTC", "").replace("Z", "+00:00")
    if " " in s and "T" not in s:
        s = s.replace(" ", "T", 1)
    try:
        dt = datetime.fromisoformat(s)
    except ValueError:
        return None
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


def iso_z(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    return dt.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def now_utc() -> datetime:
    return datetime.now(UTC)
