"""Assemble API responses from a data view. Each card is built in isolation: a malformed
or missing product degrades that card (reported in `errors`) and never the whole response."""

from __future__ import annotations

from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Any, TypeVar

from . import content
from .alerts import parse_alerts
from .models import (
    Alert,
    CardError,
    Explanation,
    Forecast,
    Freshness,
    PredictedDay,
    Reading,
    ScaleProbability,
    Scales,
    ScaleValue,
    Series,
    SeriesPoint,
    Status,
    Timeline,
    TimelineEvent,
)
from .normalize import (
    Point,
    parse_flares,
    parse_forecast_text,
    parse_kp,
    parse_kp_forecast,
    parse_propagated_wind,
    parse_protons,
    parse_rtsw,
    parse_xrays,
)
from .scales import flare_class, g_level_from_kp, level_name, s_level_from_pfu
from .sources.noaa import SOURCE_LINKS
from .store import CORE, View, window_bounds
from .timeutil import iso_z, parse_utc

T = TypeVar("T")

NOAA = "NOAA SWPC"
SRC_KP = "NOAA SWPC planetary K-index"
SRC_XRAY = "NOAA GOES X-ray flux"
SRC_WIND = "NOAA real-time solar wind"
SRC_PROTON = "NOAA GOES proton flux"


def _guard(errors: list[CardError], card: str, fn: Callable[[], T]) -> T | None:
    try:
        return fn()
    except Exception as exc:  # noqa: BLE001
        errors.append(CardError(card=card, message=f"{type(exc).__name__}: {exc}"[:160]))
        return None


def _wind_source(view: View) -> str:
    return "NASA OMNI solar wind (archived)" if view.mode == "demo" else SRC_WIND


# ---------------------------------------------------------------- scales


def _int(x: Any) -> int | None:
    try:
        return int(x)
    except (TypeError, ValueError):
        return None


def _scale_value(scale: str, block: dict | None, provenance: str, issued: str | None) -> ScaleValue | None:
    if not isinstance(block, dict):
        return None
    level = _int(block.get("Scale"))
    return ScaleValue(
        scale=scale,
        level=level,
        label=level_name(level) if level is not None else None,
        noaa_text=block.get("Text"),
        meaning=content.meaning(scale, level) if level is not None else None,
        issued_at=issued,
        provenance=provenance,
        source="NOAA SWPC space weather scales",
        source_url=SOURCE_LINKS["scales"],
    )


def build_scales(payload: Any) -> Scales:
    if not isinstance(payload, dict) or "0" not in payload:
        raise ValueError("noaa-scales payload missing current block")

    def stamp(block: dict) -> str | None:
        return iso_z(parse_utc(f"{block.get('DateStamp', '')}T{block.get('TimeStamp', '00:00:00')}"))

    cur = payload["0"]
    issued = stamp(cur)
    out = Scales(issued_at=issued)
    for s in ("R", "S", "G"):
        v = _scale_value(s, cur.get(s), "observed", issued)
        if v:
            out.current[s] = v
    past = payload.get("-1")
    if isinstance(past, dict):
        for s in ("R", "S", "G"):
            v = _scale_value(s, past.get(s), "observed", stamp(past))
            if v:
                out.past_24h[s] = v
    for key in ("1", "2", "3"):
        day = payload.get(key)
        if not isinstance(day, dict):
            continue
        r, s_ = day.get("R") or {}, day.get("S") or {}
        common = {"provenance": "official_forecast", "source": "NOAA SWPC scales outlook", "source_url": SOURCE_LINKS["scales"]}
        out.predicted.append(
            PredictedDay(
                date=str(day.get("DateStamp")),
                R=ScaleProbability(scale="R", minor_prob=_int(r.get("MinorProb")), major_prob=_int(r.get("MajorProb")), **common),
                S=ScaleProbability(scale="S", minor_prob=_int(s_.get("Prob")), **common),
                G=_scale_value("G", day.get("G"), "official_forecast", stamp(day)),
            )
        )
    return out


def scales_from_alerts(alerts: list[Alert]) -> Scales:
    """Fallback when noaa-scales.json is unavailable: quote the level NOAA stated in the most
    recent alert of each scale. Nothing is recomputed."""
    out = Scales()
    for s in ("R", "S", "G"):
        a = next((a for a in alerts if a.noaa_scale and a.noaa_scale.scale == s and a.kind != "watch"), None)
        if a and a.noaa_scale:
            out.current[s] = ScaleValue(
                scale=s,
                level=a.noaa_scale.level,
                label=a.noaa_scale.label,
                noaa_text=f"From NOAA message {a.message_code} issued {a.issue_time}",
                meaning=content.meaning(s, a.noaa_scale.level),
                issued_at=a.issue_time,
                provenance="observed",
                source="NOAA SWPC alert message",
                source_url=SOURCE_LINKS["alerts"],
            )
    return out


# ---------------------------------------------------------------- readings


def _latest(points: list[Point], as_of: datetime) -> Point | None:
    pts = [p for p in points if p.t <= as_of + timedelta(minutes=5)]
    return pts[-1] if pts else None


def build_readings(view: View, errors: list[CardError]) -> dict[str, Reading]:
    out: dict[str, Reading] = {}

    def kp() -> None:
        p = _latest(parse_kp(view.get("kp")), view.as_of)
        if p:
            out["kp"] = Reading(
                key="kp", label="Kp index", value=p.v, unit="", time=iso_z(p.t), display=f"{p.v:.2f}",
                derived={"g_level": g_level_from_kp(p.v), "note": "G level mapped from Kp for colour only"},
                provenance="observed", source=SRC_KP, source_url=SOURCE_LINKS["kp"],
            )

    def wind() -> None:
        speed = _latest(parse_rtsw(view.get("wind_rtsw"), "proton_speed"), view.as_of) or _latest(
            parse_propagated_wind(view.get("wind_7d"), "speed"), view.as_of
        )
        dens = _latest(parse_rtsw(view.get("wind_rtsw"), "proton_density"), view.as_of) or _latest(
            parse_propagated_wind(view.get("wind_7d"), "density"), view.as_of
        )
        bz = _latest(parse_rtsw(view.get("mag_rtsw"), "bz_gsm"), view.as_of) or _latest(
            parse_propagated_wind(view.get("wind_7d"), "bz"), view.as_of
        )
        src = _wind_source(view)
        if speed:
            out["wind_speed"] = Reading(key="wind_speed", label="Solar wind speed", value=round(speed.v, 1), unit="km/s",
                                        time=iso_z(speed.t), display=f"{speed.v:.0f}", provenance="observed", source=src,
                                        source_url=SOURCE_LINKS["wind"])
        if dens:
            out["wind_density"] = Reading(key="wind_density", label="Solar wind density", value=round(dens.v, 2),
                                          unit="p/cm³", time=iso_z(dens.t), display=f"{dens.v:.1f}", provenance="observed",
                                          source=src, source_url=SOURCE_LINKS["wind"])
        if bz:
            out["bz"] = Reading(key="bz", label="IMF Bz", value=round(bz.v, 2), unit="nT", time=iso_z(bz.t),
                                display=f"{bz.v:+.1f}", derived={"direction": "south" if bz.v < 0 else "north"},
                                provenance="observed", source=src, source_url=SOURCE_LINKS["wind"])

    def xray() -> None:
        pts = parse_xrays(view.get("xrays_6h")) or parse_xrays(view.get("xrays_7d"))
        p = _latest(pts, view.as_of)
        if p:
            out["xray"] = Reading(
                key="xray", label="X-ray flux", value=p.v, unit="W/m²", time=iso_z(p.t), display=flare_class(p.v),
                derived={"flare_class": flare_class(p.v), "note": "Class mapped from flux using NOAA thresholds"},
                provenance="observed", source=SRC_XRAY, source_url=SOURCE_LINKS["xrays"],
            )

    def protons() -> None:
        p = _latest(parse_protons(view.get("protons_6h")), view.as_of)
        if p:
            out["proton_10mev"] = Reading(
                key="proton_10mev", label="Protons ≥10 MeV", value=p.v, unit="pfu", time=iso_z(p.t),
                display=f"{p.v:.2g}", derived={"s_level": s_level_from_pfu(p.v)},
                provenance="observed", source=SRC_PROTON, source_url=SOURCE_LINKS["protons"],
            )

    for name, fn in (("kp", kp), ("wind", wind), ("xray", xray), ("protons", protons)):
        _guard(errors, f"reading:{name}", fn)
    return out


# ---------------------------------------------------------------- status


def _with_meaning(a: Alert) -> Alert:
    if a.noaa_scale:
        a.meaning = content.meaning(a.noaa_scale.scale, a.noaa_scale.level)
    return a


def build_status(view: View) -> Status:
    errors: list[CardError] = []
    alerts = _guard(errors, "alerts", lambda: parse_alerts(view.get("alerts"))) or []
    latest = _with_meaning(alerts[0]) if alerts else None
    scales = _guard(errors, "scales", lambda: build_scales(view.get("scales")))
    if scales is None and alerts:
        scales = scales_from_alerts(alerts)
    readings = build_readings(view, errors)
    stale = any(view.freshness[k].stale for k in CORE if k in view.freshness)
    freshness = Freshness(
        data_mode=view.mode, mode_label=view.label, as_of=iso_z(view.as_of) or "", stale=stale,
        feed_down=view.feed_down, products=view.freshness,
    )
    for n in view.notes:
        errors.append(CardError(card="mode", message=n))
    return Status(
        data_mode=view.mode, mode_label=view.label, synthetic=view.synthetic, freshness=freshness,
        latest_alert=latest, scales=scales, readings=readings, errors=errors,
    )


def build_alerts(view: View, limit: int = 50) -> list[Alert]:
    return [_with_meaning(a) for a in parse_alerts(view.get("alerts"))[:limit]]


# ---------------------------------------------------------------- timeline


def _bucket(points: list[Point], start: datetime, end: datetime, n: int, how: str) -> list[SeriesPoint]:
    pts = [p for p in points if start <= p.t <= end]
    if len(pts) <= n:
        return [SeriesPoint(t=iso_z(p.t), v=p.v) for p in pts]
    width = (end - start).total_seconds() / n
    buckets: dict[int, list[Point]] = {}
    for p in pts:
        buckets.setdefault(int((p.t - start).total_seconds() // width), []).append(p)
    out = []
    for _, bp in sorted(buckets.items()):
        if how == "max":
            sel = max(bp, key=lambda p: p.v)
        elif how == "min":
            sel = min(bp, key=lambda p: p.v)
        else:
            sel = Point(bp[len(bp) // 2].t, sum(p.v for p in bp) / len(bp))
        out.append(SeriesPoint(t=iso_z(sel.t), v=sel.v))
    return out


def _series(key: str, label: str, unit: str, pts: list[SeriesPoint], src: str, url: str, note: str | None = None) -> Series:
    return Series(key=key, label=label, unit=unit, points=pts, provenance="observed", source=src, source_url=url, note=note)


def _shift(points: list[Point], delta: timedelta) -> list[Point]:
    return [Point(p.t + delta, p.v) for p in points]


def build_timeline(view: View, window: str) -> Timeline:
    start, end = window_bounds(view, window)
    dur = end - start
    n = 480
    errors: list[CardError] = []
    tl = Timeline(data_mode=view.mode, window=window, start=iso_z(start) or "", end=iso_z(end) or "")

    def xray() -> None:
        pts = parse_xrays(view.get("xrays_7d"))
        if window == "6h" and view.get("xrays_6h"):
            pts = parse_xrays(view.get("xrays_6h")) or pts
        tl.xray = _series("xray", "X-ray flux 0.1–0.8 nm", "W/m²", _bucket(pts, start, end, n, "max"), SRC_XRAY, SOURCE_LINKS["xrays"])
        prev = _bucket(_shift(pts, dur), start, end, n, "max")
        if prev:
            tl.previous["xray"] = _series("xray_prev", "X-ray flux, previous window", "W/m²", prev, SRC_XRAY, SOURCE_LINKS["xrays"])

    def kp() -> None:
        pts = parse_kp(view.get("kp"))
        tl.kp = _series("kp", "Kp index", "", [SeriesPoint(t=iso_z(p.t), v=p.v) for p in pts if start - timedelta(hours=3) < p.t <= end],
                        SRC_KP, SOURCE_LINKS["kp"])
        prev = [SeriesPoint(t=iso_z(p.t), v=p.v) for p in _shift(pts, dur) if start - timedelta(hours=3) < p.t <= end]
        if prev:
            tl.previous["kp"] = _series("kp_prev", "Kp, previous window", "", prev, SRC_KP, SOURCE_LINKS["kp"])
        fc = [p for p in parse_kp_forecast(view.get("kp_forecast")) if p.status == "predicted" and p.t > end - timedelta(hours=3)]
        if fc and view.mode != "demo":
            tl.kp_predicted = Series(
                key="kp_predicted", label="Kp, NOAA predicted", unit="",
                points=[SeriesPoint(t=iso_z(p.t), v=p.v) for p in fc[:8]],
                provenance="official_forecast", source="NOAA SWPC Kp forecast", source_url=SOURCE_LINKS["kp"],
            )

    def wind() -> None:
        src = _wind_source(view)
        speed = parse_propagated_wind(view.get("wind_7d"), "speed")
        dens = parse_propagated_wind(view.get("wind_7d"), "density")
        bz = parse_propagated_wind(view.get("wind_7d"), "bz")
        if window in ("6h", "24h"):
            # the 1-minute real-time product is denser near "now"
            speed = parse_rtsw(view.get("wind_rtsw"), "proton_speed") or speed
            dens = parse_rtsw(view.get("wind_rtsw"), "proton_density") or dens
            bz = parse_rtsw(view.get("mag_rtsw"), "bz_gsm") or bz
        tl.wind_speed = _series("wind_speed", "Solar wind speed", "km/s", _bucket(speed, start, end, n, "mean"), src, SOURCE_LINKS["wind"])
        tl.wind_density = _series("wind_density", "Solar wind density", "p/cm³", _bucket(dens, start, end, n, "mean"), src, SOURCE_LINKS["wind"])
        tl.bz = _series("bz", "IMF Bz (GSM)", "nT", _bucket(bz, start, end, n, "min"), src, SOURCE_LINKS["wind"])
        prev = _bucket(_shift(speed, dur), start, end, n, "mean")
        if prev:
            tl.previous["wind_speed"] = _series("wind_speed_prev", "Wind speed, previous window", "km/s", prev, src, SOURCE_LINKS["wind"])

    def events() -> None:
        evs: list[TimelineEvent] = []
        for a in parse_alerts(view.get("alerts")):
            t = parse_utc(a.issue_time)
            if not t or not (start <= t <= end) or a.kind in ("continued", "cancel"):
                continue
            lvl = f"{a.noaa_scale.scale}{a.noaa_scale.level}" if a.noaa_scale else None
            evs.append(TimelineEvent(id=a.id, time=a.issue_time or "", kind=a.kind, label=a.headline or a.event_type,
                                     level=lvl, provenance=a.provenance, source=a.source, source_url=a.source_url))
        for f in parse_flares(view.get("flares_7d")):
            if start <= f.peak <= end and f.max_class[0] in "MX":
                evs.append(TimelineEvent(id=f"flare-{iso_z(f.peak)}", time=iso_z(f.peak) or "", kind="flare",
                                         label=f"{f.max_class} flare peak", level=f.max_class, provenance="observed",
                                         source="NOAA GOES flare list", source_url=SOURCE_LINKS["xrays"]))
        tl.events = sorted(evs, key=lambda e: e.time, reverse=True)

    for name, fn in (("xray", xray), ("kp", kp), ("wind", wind), ("events", events)):
        _guard(errors, f"timeline:{name}", fn)
    tl.errors = errors
    return tl


# ---------------------------------------------------------------- forecast & explain


def build_forecast(view: View) -> Forecast:
    raw = view.get("forecast_3day")
    if not isinstance(raw, str):
        raise ValueError("3-day forecast unavailable")
    f = parse_forecast_text(raw)
    return Forecast(data_mode=view.mode, issued_at=iso_z(f.issued_at), raw_text=f.raw_text, sections=f.sections,
                    provenance="official_forecast", source="NOAA SWPC 3-day forecast", source_url=SOURCE_LINKS["forecast"])


def explain_rule(alert: Alert | None, scale: str | None, level: int | None, audience: str, lang: str,
                 reason: str | None = None) -> Explanation:
    if alert and alert.noaa_scale:
        scale, level = alert.noaa_scale.scale, alert.noaa_scale.level
    lib = content.impacts()
    if scale is None:
        summary = (
            f"NOAA issued: {alert.headline or alert.event_type}. This message type has no R, S or G scale level."
            if alert else "No NOAA scale level is in effect."
        )
        items = []
    else:
        summary = content.summary(scale, level) or ""
        items = content.impact_items(scale, level)
    return Explanation(
        alert_id=alert.id if alert else None, scale=scale, level=level, audience=audience, lang=lang,
        summary=summary, items=items, provenance="explanation_rule", standing_note=lib["standing_note"],
        fallback_reason=reason,
    )


def find_alert(view: View, alert_id: str | None) -> Alert | None:
    alerts = parse_alerts(view.get("alerts"))
    if alert_id is None:
        return alerts[0] if alerts else None
    return next((a for a in alerts if a.id == alert_id), None)


class Target:
    """What an explanation is about: a specific NOAA message, or a scale level."""

    def __init__(self, alert: Alert | None, scale: str | None, level: int | None, issue_time: str | None, event_type: str):
        self.alert, self.scale, self.level, self.issue_time, self.event_type = alert, scale, level, issue_time, event_type

    @property
    def id(self) -> str:
        return self.alert.id if self.alert else f"scale-{self.scale}{self.level}-{self.issue_time or 'na'}"


def resolve_target(view: View, alert_id: str | None, scale: str | None, level: int | None) -> Target:
    """Explicit alert > explicit scale/level > latest scaled alert if it is the newest message or under
    24 h old > NOAA's highest current level (G on ties). Never presents a stale alert as current."""
    if alert_id:
        a = find_alert(view, alert_id)
        if a:
            return Target(a, a.noaa_scale.scale if a.noaa_scale else None, a.noaa_scale.level if a.noaa_scale else None,
                          a.issue_time, a.event_type)
    if scale is not None:
        return Target(None, scale, level or 0, None, content.impacts()["scales"][scale]["name"])
    alerts = parse_alerts(view.get("alerts"))
    scaled = next((a for a in alerts if a.noaa_scale), None)
    if scaled and scaled.noaa_scale:
        t = parse_utc(scaled.issue_time)
        if (alerts and alerts[0] is scaled) or (t and view.as_of - t <= timedelta(hours=24)):
            return Target(scaled, scaled.noaa_scale.scale, scaled.noaa_scale.level, scaled.issue_time, scaled.event_type)
    st = build_status(view)
    levels = current_levels(st)
    best = max(("R", "S", "G"), key=lambda k: (levels[k] or 0, k == "G"))
    cur = st.scales.current.get(best) if st.scales else None
    return Target(None, best, levels[best] or 0, cur.issued_at if cur else None, content.impacts()["scales"][best]["name"])


def current_levels(status: Status) -> dict[str, int | None]:
    levels: dict[str, int | None] = {}
    for s in ("R", "S", "G"):
        v = status.scales.current.get(s) if status.scales else None
        levels[s] = v.level if v and v.level is not None else 0
    return levels

