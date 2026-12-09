"""API response models. Every user-visible item carries a provenance kind."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

Provenance = Literal["observed", "official_forecast", "derived", "explanation_rule", "explanation_ai"]
DataMode = Literal["live", "sample", "demo"]
ScaleLetter = Literal["R", "S", "G"]


class Tagged(BaseModel):
    provenance: Provenance
    source: str
    source_url: str | None = None


class ScaleValue(Tagged):
    scale: ScaleLetter
    level: int | None = None  # None means NOAA gave no level (e.g. only a probability)
    label: str | None = None  # NOAA level name: Minor ... Extreme, or None
    noaa_text: str | None = None  # NOAA's own text field, verbatim
    meaning: str | None = None  # short explanation_rule text from impacts.yaml
    issued_at: str | None = None


class ScaleProbability(Tagged):
    scale: ScaleLetter
    minor_prob: int | None = None  # R1-R2 or S1+ probability %
    major_prob: int | None = None  # R3+ probability %


class PredictedDay(BaseModel):
    date: str
    R: ScaleProbability | None = None
    S: ScaleProbability | None = None
    G: ScaleValue | None = None


class Scales(BaseModel):
    current: dict[str, ScaleValue] = Field(default_factory=dict)
    past_24h: dict[str, ScaleValue] = Field(default_factory=dict)
    predicted: list[PredictedDay] = Field(default_factory=list)
    issued_at: str | None = None


class AlertScale(BaseModel):
    scale: ScaleLetter
    level: int
    label: str


class Alert(Tagged):
    id: str
    product_id: str
    message_code: str | None = None
    serial: str | None = None
    issue_time: str | None = None
    kind: Literal["alert", "warning", "watch", "summary", "continued", "cancel", "extended", "other"]
    event_type: str
    headline: str | None = None
    noaa_scale: AlertScale | None = None
    meaning: str | None = None
    raw_text: str


class Reading(Tagged):
    key: str
    label: str
    value: float | None
    unit: str
    time: str | None = None
    display: str | None = None  # e.g. "M1.3" for x-ray
    derived: dict | None = None  # derived extras, e.g. {"g_level": 2} — always provenance "derived"


class ProductFreshness(BaseModel):
    ok: bool
    fetched_at: str | None = None
    age_s: float | None = None
    stale: bool = False
    error: str | None = None


class Freshness(BaseModel):
    data_mode: DataMode
    mode_label: str
    as_of: str
    stale: bool
    feed_down: bool
    products: dict[str, ProductFreshness] = Field(default_factory=dict)


class CardError(BaseModel):
    card: str
    message: str


class Status(BaseModel):
    data_mode: DataMode
    mode_label: str
    synthetic: bool = False
    freshness: Freshness
    latest_alert: Alert | None = None
    scales: Scales | None = None
    readings: dict[str, Reading] = Field(default_factory=dict)
    errors: list[CardError] = Field(default_factory=list)


class SeriesPoint(BaseModel):
    t: str
    v: float | None


class Series(Tagged):
    key: str
    label: str
    unit: str
    points: list[SeriesPoint]
    note: str | None = None


class TimelineEvent(Tagged):
    id: str
    time: str
    kind: str
    label: str
    level: str | None = None


class Timeline(BaseModel):
    data_mode: DataMode
    window: str
    start: str
    end: str
    xray: Series | None = None
    kp: Series | None = None
    kp_predicted: Series | None = None
    wind_speed: Series | None = None
    wind_density: Series | None = None
    bz: Series | None = None
    events: list[TimelineEvent] = Field(default_factory=list)
    previous: dict[str, Series] = Field(default_factory=dict)
    errors: list[CardError] = Field(default_factory=list)


class Forecast(Tagged):
    data_mode: DataMode
    issued_at: str | None
    raw_text: str
    sections: dict[str, str] = Field(default_factory=dict)


class ImpactItem(BaseModel):
    impact_id: str
    system: str
    system_label: str
    text: str
    source_url: str
    provenance: Provenance = "explanation_rule"


class Explanation(BaseModel):
    alert_id: str | None
    scale: ScaleLetter | None
    level: int | None
    audience: str
    lang: str
    summary: str
    items: list[ImpactItem]
    provenance: Provenance
    label: str | None = None  # "AI-simplified explanation, not an official forecast" for AI
    standing_note: str
    fallback_reason: str | None = None
