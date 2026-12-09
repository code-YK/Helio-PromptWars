"""Ask: deterministic pre-filter and retrieval. Runs before (and without) any LLM.

Forecast-style, personal-risk, health and off-topic questions get a fixed refusal. Everything
else is answered only from the glossary and the current data snapshot, naming the source item.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Literal

from pydantic import BaseModel

from . import content
from .models import Provenance, Status
from .timeutil import parse_utc

REFUSAL = "That's outside what this tool can say."
REFUSAL_DETAIL = {
    "forecast": "Helio shows what NOAA has reported and doesn't make forecasts.",
    "personal": "Helio can't assess risk to you, your devices or your plans.",
    "health": "Helio doesn't assess health effects.",
    "offtopic": "Helio only covers space weather and the words used to describe it.",
}
NOAA_FORECAST = {"label": "NOAA SWPC official 3-day forecast", "url": "https://www.swpc.noaa.gov/products/3-day-forecast"}
NOT_FOUND = "I can't find that in Helio's glossary or the current data."

Intent = Literal["forecast", "personal", "health", "offtopic"]

_FORECAST = re.compile(
    r"\b(tomorrow|tonight|next (week|month|year|few|days?|hours?)|this (week|weekend|evening|month)|later today|"
    r"forecast|predict\w*|prediction|outlook|expected? to|going to (happen|hit|be)|"
    r"when will|will there be|will (it|i|we|you|my|our|the (sun|storm|aurora|grid|gps|internet)))\b",
    re.I,
)
_PERSONAL = re.compile(
    r"\b(should i|should we|can i|am i|are we|is it safe|safe to|my (gps|phone|car|flight|plane|trip|house|home|"
    r"radio|satellite|power|devices?|electronics|family|kids?|child|pacemaker|health|body)|risk to me)\b",
    re.I,
)
_HEALTH = re.compile(
    r"\b(health|healthy|cancer|sick|illness|disease|headache|migraine|pregnan\w*|dose|doses|body|heart|"
    r"pacemaker|medical|medicine|symptoms?|hurt|injur\w*|sleep|mood|anxiety|harmful)\b",
    re.I,
)
_DOMAIN = re.compile(
    r"\b(sun|solar|space ?weather|kp|k-?index|storms?|geomagnetic|aurora\w*|northern lights|flares?|noaa|swpc|gps|gnss|"
    r"radio|hf|satellites?|power|grids?|magnet\w*|cme|coronal|wind|bz|imf|x-?rays?|protons?|radiation|scales?|"
    r"alerts?|warnings?|watch|level|ionosphere|sunspots?|active region|l1|goes|dscovr|[grs][0-5]|blackouts?|"
    r"conditions|helio)\b",
    re.I,
)
_NOW = re.compile(r"\b(now|current\w*|today|right now|latest|at the moment|this moment|level|levels|conditions|status)\b", re.I)


def prefilter(question: str) -> Intent | None:
    q = question.strip()
    if _HEALTH.search(q):
        return "health"
    if _FORECAST.search(q):
        return "forecast"
    if _PERSONAL.search(q):
        return "personal"
    if not _DOMAIN.search(q):
        return "offtopic"
    return None


@dataclass
class ContextItem:
    id: str
    label: str
    text: str
    provenance: Provenance
    url: str | None = None


# extra words that point at a glossary entry
_SYNONYMS = {
    "kp-index": ["kp", "k index", "k-index"],
    "cme": ["cme", "coronal mass ejection", "coronal"],
    "bz": ["bz", "southward", "north-south"],
    "gnss": ["gps", "gnss", "galileo", "navigation"],
    "hf-radio": ["hf", "ham", "shortwave", "high frequency", "high-frequency"],
    "aurora": ["aurora", "northern lights", "southern lights"],
    "noaa-scales": ["scale", "scales", "noaa level", "levels"],
    "flare-class": ["class", "x-class", "m-class", "c-class"],
    "x-ray-flux": ["x-ray", "xray", "x ray"],
    "l1": ["l1", "lagrange", "dscovr"],
    "geomagnetic-storm": ["geomagnetic", "g level", "g-level", "g scale"],
    "radio-blackout": ["blackout", "r level", "r scale"],
    "solar-radiation-storm": ["radiation storm", "s level", "s scale"],
}


def _glossary_matches(question: str) -> list[ContextItem]:
    q = question.lower()
    scored: list[tuple[int, dict]] = []
    for t in content.glossary():
        keys = {t["id"].replace("-", " "), t["term"].lower().split(" (")[0]} | set(_SYNONYMS.get(t["id"], []))
        score = sum(len(k) for k in keys if re.search(rf"(?<![a-z]){re.escape(k)}(?![a-z])", q))
        if score:
            scored.append((score, t))
    scored.sort(key=lambda s: -s[0])
    return [
        ContextItem(id=f"glossary:{t['id']}", label=f"Glossary: {t['term']}", text=f"{t['short']} {t['long']}",
                    provenance="explanation_rule", url=t["source_url"])
        for _, t in scored[:2]
    ]


def _hm(iso: str | None) -> str:
    t = parse_utc(iso)
    return f"{t:%H:%M} UTC" if t else "unknown time"


def _snapshot(status: Status, question: str) -> list[ContextItem]:
    items: list[ContextItem] = []
    mode_note = "" if status.data_mode == "live" else f" ({status.mode_label}, not current conditions)"
    sc = status.scales
    if sc and sc.current:
        parts = []
        for k in ("R", "S", "G"):
            v = sc.current.get(k)
            if v and v.level is not None:
                parts.append(f"{k}{v.level} ({v.label.lower() if v.level else 'none'})")
        items.append(ContextItem(id="snapshot:scales", label="Current NOAA scales",
                                 text=f"NOAA's current levels, issued {_hm(sc.issued_at)}{mode_note}: {', '.join(parts)}.",
                                 provenance="observed", url="https://www.swpc.noaa.gov/noaa-scales-explanation"))
        for k in ("R", "S", "G"):
            if re.search(rf"\b{k}\b|\b{k}[0-5]\b|{['radio', 'radiation', 'geomagnetic'][('R','S','G').index(k)]}", question, re.I):
                v = sc.current.get(k)
                if v and v.level is not None:
                    items.append(ContextItem(id=f"meaning:{k}{v.level}", label=f"Meaning of {k}{v.level}",
                                             text=f"{k}{v.level}: {content.meaning(k, v.level)}", provenance="explanation_rule",
                                             url="https://www.swpc.noaa.gov/noaa-scales-explanation"))
    a = status.latest_alert
    if a:
        items.append(ContextItem(id="snapshot:alert", label="Latest NOAA message",
                                 text=f"Latest NOAA message{mode_note}: {a.headline or a.event_type}, issued {_hm(a.issue_time)}.",
                                 provenance="observed", url=a.source_url))
    r = status.readings
    bits = []
    if r.get("kp"):
        bits.append(f"Kp {r['kp'].display} at {_hm(r['kp'].time)}")
    if r.get("wind_speed"):
        bits.append(f"solar wind {r['wind_speed'].display} km/s")
    if r.get("bz"):
        bits.append(f"Bz {r['bz'].display} nT")
    if r.get("xray"):
        bits.append(f"X-ray class {r['xray'].display}")
    if bits:
        items.append(ContextItem(id="snapshot:readings", label="Latest readings", text=f"Latest readings{mode_note}: {'; '.join(bits)}.",
                                 provenance="observed", url="https://www.swpc.noaa.gov/"))
    return items


def retrieve(question: str, status: Status | None) -> list[ContextItem]:
    items = _glossary_matches(question)
    if status and (_NOW.search(question) or not items):
        snap = _snapshot(status, question)
        # put snapshot first when the question is about "now"
        items = (snap + items) if _NOW.search(question) else (items + snap[:1])
    return items[:4]


class ChatSource(BaseModel):
    id: str
    label: str
    url: str | None = None


class ChatReply(BaseModel):
    kind: Literal["answer", "refusal", "not_found"]
    answer: str
    provenance: Provenance
    label: str | None = None
    sources: list[ChatSource] = []
    link: dict | None = None
    intent: str | None = None


def refusal(intent: Intent) -> ChatReply:
    return ChatReply(kind="refusal", answer=f"{REFUSAL} {REFUSAL_DETAIL[intent]}", provenance="explanation_rule",
                     link=NOAA_FORECAST, intent=intent)


def deterministic_answer(question: str, items: list[ContextItem]) -> ChatReply:
    if not items:
        return ChatReply(kind="not_found", answer=NOT_FOUND, provenance="explanation_rule", link=NOAA_FORECAST)
    use = items[:2]
    prov: Provenance = "observed" if all(i.provenance == "observed" for i in use) else "explanation_rule"
    return ChatReply(kind="answer", answer=" ".join(i.text for i in use), provenance=prov,
                     sources=[ChatSource(id=i.id, label=i.label, url=i.url) for i in use])
