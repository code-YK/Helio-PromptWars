"""Normalize raw NOAA payloads into (UTC datetime, value) points.

Each parser is defensive: unknown shapes yield empty results and a bad row is skipped. Rows are
returned oldest-first regardless of the source order.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from .timeutil import parse_utc


@dataclass(frozen=True)
class Point:
    t: datetime
    v: float


def _num(x: Any) -> float | None:
    if x is None or isinstance(x, bool):
        return None
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(v):
        return None
    return v


def _rows_as_dicts(payload: Any) -> list[dict]:
    """Accept both list-of-dicts and NOAA's older header-row list-of-lists format."""
    if not isinstance(payload, list) or not payload:
        return []
    if isinstance(payload[0], dict):
        return [r for r in payload if isinstance(r, dict)]
    if isinstance(payload[0], list) and all(isinstance(h, str) for h in payload[0]):
        header = payload[0]
        return [dict(zip(header, r, strict=False)) for r in payload[1:] if isinstance(r, list)]
    return []


def _sorted(points: list[Point]) -> list[Point]:
    return sorted(points, key=lambda p: p.t)


def _get(row: dict, *keys: str) -> Any:
    for k in keys:
        if k in row:
            return row[k]
    lower = {k.lower(): v for k, v in row.items()}
    for k in keys:
        if k.lower() in lower:
            return lower[k.lower()]
    return None


def parse_kp(payload: Any) -> list[Point]:
    out = []
    for r in _rows_as_dicts(payload):
        t = parse_utc(_get(r, "time_tag"))
        v = _num(_get(r, "Kp", "kp", "estimated_kp"))
        if t and v is not None and 0 <= v <= 9:
            out.append(Point(t, v))
    return _sorted(out)


@dataclass(frozen=True)
class KpForecastPoint:
    t: datetime
    v: float
    status: str  # observed | estimated | predicted
    noaa_scale: str | None


def parse_kp_forecast(payload: Any) -> list[KpForecastPoint]:
    out = []
    for r in _rows_as_dicts(payload):
        t = parse_utc(_get(r, "time_tag"))
        v = _num(_get(r, "kp", "Kp"))
        status = str(_get(r, "observed") or "").lower()
        if t and v is not None and status:
            scale = _get(r, "noaa_scale")
            out.append(KpForecastPoint(t, v, status, str(scale) if scale else None))
    return sorted(out, key=lambda p: p.t)


def parse_xrays(payload: Any, energy: str = "0.1-0.8nm") -> list[Point]:
    out = []
    for r in _rows_as_dicts(payload):
        if str(_get(r, "energy") or "") != energy:
            continue
        t = parse_utc(_get(r, "time_tag"))
        v = _num(_get(r, "flux"))
        if t and v is not None and v > 0:
            out.append(Point(t, v))
    return _sorted(out)


@dataclass(frozen=True)
class Flare:
    begin: datetime | None
    peak: datetime
    end: datetime | None
    max_class: str
    satellite: int | None


def parse_flares(payload: Any) -> list[Flare]:
    out = []
    for r in _rows_as_dicts(payload):
        peak = parse_utc(_get(r, "max_time"))
        cls = _get(r, "max_class")
        if not peak or not isinstance(cls, str) or not re.match(r"^[ABCMX]\d", cls):
            continue
        sat = _num(_get(r, "satellite"))
        out.append(
            Flare(parse_utc(_get(r, "begin_time")), peak, parse_utc(_get(r, "end_time")), cls, int(sat) if sat else None)
        )
    # the live list can repeat an event while it is in progress; keep the last row per peak
    dedup = {(f.begin, f.peak): f for f in out}
    return sorted(dedup.values(), key=lambda f: f.peak)


def parse_protons(payload: Any, energy: str = ">=10 MeV") -> list[Point]:
    out = []
    for r in _rows_as_dicts(payload):
        if str(_get(r, "energy") or "").replace(" ", "") != energy.replace(" ", ""):
            continue
        t = parse_utc(_get(r, "time_tag"))
        v = _num(_get(r, "flux"))
        if t and v is not None and v >= 0:
            out.append(Point(t, v))
    return _sorted(out)


def parse_rtsw(payload: Any, field: str) -> list[Point]:
    """Real-time solar wind (1-min). Only rows from the spacecraft flagged active are used."""
    out = []
    for r in _rows_as_dicts(payload):
        if r.get("active") is False:
            continue
        t = parse_utc(_get(r, "time_tag"))
        v = _num(_get(r, field))
        if t and v is not None:
            out.append(Point(t, v))
    return _sorted(out)


def parse_propagated_wind(payload: Any, field: str) -> list[Point]:
    out = []
    for r in _rows_as_dicts(payload):
        t = parse_utc(_get(r, "time_tag"))
        v = _num(_get(r, field))
        if t and v is not None:
            out.append(Point(t, v))
    return _sorted(out)


@dataclass
class ForecastText:
    issued_at: datetime | None
    raw_text: str
    sections: dict[str, str]


_SECTION = re.compile(r"^([A-C])\.\s+(.+)$", re.M)


def parse_forecast_text(text: str) -> ForecastText:
    text = text.replace("\r\n", "\n")
    issued = None
    m = re.search(r"^:Issued:\s*(.+)$", text, re.M)
    if m:
        issued = parse_utc(m.group(1).strip())
    sections: dict[str, str] = {}
    heads = list(_SECTION.finditer(text))
    names = {"A": "geomagnetic", "B": "radiation", "C": "radio_blackout"}
    for i, h in enumerate(heads):
        end = heads[i + 1].start() if i + 1 < len(heads) else len(text)
        sections[names.get(h.group(1), h.group(1))] = text[h.start() : end].strip()
    return ForecastText(issued, text.strip(), sections)
