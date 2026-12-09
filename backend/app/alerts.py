"""Parse NOAA SWPC alert/watch/warning messages.

Messages are free-form text. We extract only: message code, serial, issue time, headline and
the level NOAA itself states (the "NOAA Scale:" line, or "Category Gn" in a watch headline).
raw_text is kept verbatim for the expandable "original NOAA message".
"""

from __future__ import annotations

import re
from typing import Any

from .models import Alert, AlertScale
from .scales import LEVEL_NAMES
from .sources.noaa import SOURCE_LINKS
from .timeutil import iso_z, parse_utc

_CODE = re.compile(r"Space Weather Message Code:\s*([A-Z0-9]+)", re.I)
_SERIAL = re.compile(r"Serial Number:\s*(\d+)", re.I)
_ISSUE = re.compile(r"Issue Time:\s*(.+?)\s*$", re.I | re.M)
_SCALE = re.compile(r"NOAA Scale:\s*([RSG])\s*([1-5])\s*(?:-\s*([A-Za-z]+))?", re.I)
_WATCH_CAT = re.compile(r"Category\s+([G])\s*([1-5])", re.I)
_HEADLINE = re.compile(
    r"^\s*((?:CONTINUED\s+ALERT|EXTENDED\s+WARNING|CANCEL\s+(?:WARNING|WATCH|ALERT|SUMMARY)|ALERT|WARNING|WATCH|SUMMARY)\s*:.*)$",
    re.I | re.M,
)

# Message-code prefixes -> plain event type. Unknown codes fall back to the headline.
_EVENT_TYPES = [
    ("K0", "Geomagnetic K-index"),
    ("A20", "Geomagnetic storm watch"),
    ("A30", "Geomagnetic storm watch"),
    ("A50", "Geomagnetic storm watch"),
    ("A99", "Geomagnetic storm watch"),
    ("XMF", "X-ray flare"),
    ("X01", "X-ray flare"),
    ("XM5", "X-ray flare"),
    ("PX", "Solar radiation (proton) event"),
    ("PC", "Solar radiation (proton) event"),
    ("EF3", "Energetic electron flux"),
    ("TP2", "Type II radio emission"),
    ("TP4", "Type IV radio emission"),
    ("10R", "10 cm radio burst"),
    ("SUD", "Geomagnetic sudden impulse"),
]


def _event_type(code: str | None, headline: str | None) -> str:
    if code:
        body = code[3:] if len(code) > 3 else code
        for prefix, label in _EVENT_TYPES:
            if body.startswith(prefix):
                return label
    if headline:
        return headline.split(":", 1)[-1].strip()[:80] or "Space weather message"
    return "Space weather message"


def _kind(headline: str | None) -> str:
    if not headline:
        return "other"
    h = headline.upper()
    if h.startswith("CONTINUED"):
        return "continued"
    if h.startswith("EXTENDED"):
        return "extended"
    if h.startswith("CANCEL"):
        return "cancel"
    for k in ("ALERT", "WARNING", "WATCH", "SUMMARY"):
        if h.startswith(k):
            return k.lower()
    return "other"


def parse_alert(item: dict[str, Any]) -> Alert | None:
    """Parse one alerts.json item. Returns None only if there is no message text at all."""
    if not isinstance(item, dict):
        return None
    raw = item.get("message")
    if not isinstance(raw, str) or not raw.strip():
        return None
    text = raw.replace("\r\n", "\n").replace("\r", "\n")
    product_id = str(item.get("product_id") or "").strip() or "UNKNOWN"

    code_m = _CODE.search(text)
    code = code_m.group(1).upper() if code_m else None
    serial_m = _SERIAL.search(text)
    serial = serial_m.group(1) if serial_m else None

    issue = None
    issue_m = _ISSUE.search(text)
    if issue_m:
        issue = parse_utc(issue_m.group(1))
    if issue is None:
        issue = parse_utc(item.get("issue_datetime"))

    head_m = _HEADLINE.search(text)
    headline = re.sub(r"\s+", " ", head_m.group(1)).strip() if head_m else None
    kind = _kind(headline)

    noaa_scale = None
    provenance = "observed"
    sc = _SCALE.search(text)
    if sc:
        level = int(sc.group(2))
        noaa_scale = AlertScale(scale=sc.group(1).upper(), level=level, label=LEVEL_NAMES[level])
    elif kind == "watch" and headline:
        wc = _WATCH_CAT.search(headline)
        if wc:
            level = int(wc.group(2))
            noaa_scale = AlertScale(scale="G", level=level, label=LEVEL_NAMES[level])
    if kind in ("watch", "warning", "extended"):
        provenance = "official_forecast"

    ident = f"{code or product_id}-{serial}" if serial else f"{product_id}-{iso_z(issue) or 'unknown'}"
    return Alert(
        id=ident,
        product_id=product_id,
        message_code=code,
        serial=serial,
        issue_time=iso_z(issue),
        kind=kind,
        event_type=_event_type(code, headline),
        headline=headline,
        noaa_scale=noaa_scale,
        raw_text=text.strip(),
        provenance=provenance,
        source="NOAA SWPC alerts, watches and warnings",
        source_url=SOURCE_LINKS["alerts"],
    )


def parse_alerts(payload: Any) -> list[Alert]:
    """Parse a whole alerts.json payload; malformed items are skipped, never fatal. Newest first."""
    if not isinstance(payload, list):
        return []
    out: list[Alert] = []
    for item in payload:
        try:
            a = parse_alert(item)
        except Exception:  # noqa: BLE001 - one bad message must not drop the rest
            a = None
        if a:
            out.append(a)
    out.sort(key=lambda a: a.issue_time or "", reverse=True)
    return out
