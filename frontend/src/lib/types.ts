// Mirrors backend/app/models.py

export type Provenance =
  | "observed"
  | "official_forecast"
  | "derived"
  | "explanation_rule"
  | "explanation_ai";
export type DataMode = "live" | "sample" | "demo";
export type ScaleLetter = "R" | "S" | "G";

export interface Tagged {
  provenance: Provenance;
  source: string;
  source_url?: string | null;
}

export interface ScaleValue extends Tagged {
  scale: ScaleLetter;
  level: number | null;
  label: string | null;
  noaa_text?: string | null;
  meaning?: string | null;
  issued_at?: string | null;
}

export interface ScaleProbability extends Tagged {
  scale: ScaleLetter;
  minor_prob: number | null;
  major_prob: number | null;
}

export interface PredictedDay {
  date: string;
  R?: ScaleProbability | null;
  S?: ScaleProbability | null;
  G?: ScaleValue | null;
}

export interface Scales {
  current: Partial<Record<ScaleLetter, ScaleValue>>;
  past_24h: Partial<Record<ScaleLetter, ScaleValue>>;
  predicted: PredictedDay[];
  issued_at?: string | null;
}

export interface Alert extends Tagged {
  id: string;
  product_id: string;
  message_code?: string | null;
  serial?: string | null;
  issue_time?: string | null;
  kind: string;
  event_type: string;
  headline?: string | null;
  noaa_scale?: { scale: ScaleLetter; level: number; label: string } | null;
  meaning?: string | null;
  raw_text: string;
}

export interface Reading extends Tagged {
  key: string;
  label: string;
  value: number | null;
  unit: string;
  time?: string | null;
  display?: string | null;
  derived?: Record<string, unknown> | null;
}

export interface ProductFreshness {
  ok: boolean;
  fetched_at?: string | null;
  age_s?: number | null;
  stale: boolean;
  error?: string | null;
}

export interface Status {
  data_mode: DataMode;
  mode_label: string;
  synthetic: boolean;
  freshness: {
    data_mode: DataMode;
    mode_label: string;
    as_of: string;
    stale: boolean;
    feed_down: boolean;
    products: Record<string, ProductFreshness>;
  };
  latest_alert: Alert | null;
  scales: Scales | null;
  readings: Partial<Record<string, Reading>>;
  errors: { card: string; message: string }[];
}

export interface SeriesPoint {
  t: string;
  v: number | null;
}

export interface Series extends Tagged {
  key: string;
  label: string;
  unit: string;
  points: SeriesPoint[];
  note?: string | null;
}

export interface TimelineEvent extends Tagged {
  id: string;
  time: string;
  kind: string;
  label: string;
  level?: string | null;
}

export type Window = "6h" | "24h" | "3d" | "7d";

export interface Timeline {
  data_mode: DataMode;
  window: Window;
  start: string;
  end: string;
  xray?: Series | null;
  kp?: Series | null;
  kp_predicted?: Series | null;
  wind_speed?: Series | null;
  wind_density?: Series | null;
  bz?: Series | null;
  events: TimelineEvent[];
  previous: Record<string, Series>;
  errors: { card: string; message: string }[];
}

export interface ImpactItem {
  impact_id: string;
  system: string;
  system_label: string;
  text: string;
  source_url: string;
  provenance: Provenance;
}

export interface ImpactMatrix {
  levels: Record<ScaleLetter, number>;
  rows: { system: string; label: string; cells: Partial<Record<ScaleLetter, ImpactItem | null>> }[];
  standing_note: string;
  radiation_disclaimer: string;
  scale_names: Record<ScaleLetter, string>;
}

export interface Explanation {
  alert_id: string | null;
  scale: ScaleLetter | null;
  level: number | null;
  audience: string;
  lang: string;
  summary: string;
  items: ImpactItem[];
  provenance: Provenance;
  label?: string | null;
  standing_note: string;
  fallback_reason?: string | null;
}

export interface GlossaryTerm {
  id: string;
  term: string;
  short: string;
  long: string;
  related: string[];
  source_url: string;
}
