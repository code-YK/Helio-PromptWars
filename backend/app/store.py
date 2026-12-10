"""Data views for the three data modes.

live   -> ProductCache (network), last-good payloads, staleness per product
sample -> saved raw snapshots in data/samples (offline fallback)
demo   -> archived May 2024 storm data in data/demo

A view hands out decoded payloads plus the reference time ("as of") that windows are measured from.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from functools import lru_cache
from pathlib import Path
from typing import Any

from .cache import ProductCache, decode
from .config import DATA_DIR
from .models import DataMode, ProductFreshness
from .snapshots import read_snapshot
from .sources.noaa import PRODUCTS
from .timeutil import iso_z, now_utc, parse_utc

CORE = ["alerts", "scales", "kp"]


@dataclass
class View:
    mode: DataMode
    label: str
    as_of: datetime
    synthetic: bool
    payloads: dict[str, Any]
    freshness: dict[str, ProductFreshness]
    feed_down: bool = False
    notes: list[str] = field(default_factory=list)
    version: str = ""

    def get(self, key: str) -> Any:
        return self.payloads.get(key)


@lru_cache(maxsize=2)
def _load_dir(name: str) -> tuple[dict[str, Any], dict[str, Any]]:
    d: Path = DATA_DIR / name
    manifest = json.loads((d / "manifest.json").read_text()) if (d / "manifest.json").exists() else {}
    payloads: dict[str, Any] = {}
    for key, product in PRODUCTS.items():
        raw = read_snapshot(d / product.filename)
        if raw is not None:
            try:
                payloads[key] = decode(key, raw)
            except (ValueError, UnicodeDecodeError):
                continue
    return payloads, manifest


def sample_view(note: str | None = None) -> View:
    payloads, manifest = _load_dir("samples")
    times = [parse_utc(v.get("fetched_at")) for v in manifest.values() if isinstance(v, dict)]
    as_of = max((t for t in times if t), default=now_utc())
    fresh = {
        k: ProductFreshness(ok=True, fetched_at=(manifest.get(k) or {}).get("fetched_at"), stale=False)
        for k in payloads
    }
    v = View("sample", "Sample data", as_of, False, payloads, fresh, version=f"sample-{iso_z(as_of)}")
    if note:
        v.notes.append(note)
    return v


def demo_view() -> View:
    payloads, manifest = _load_dir("demo")
    as_of = parse_utc(manifest.get("anchor_utc")) or now_utc()
    synthetic = bool(manifest.get("synthetic", False))
    label = "Synthetic demo data" if synthetic else "Demo data, archived May 2024"
    fresh = {k: ProductFreshness(ok=True, fetched_at=iso_z(as_of), stale=False) for k in payloads}
    return View("demo", label, as_of, synthetic, payloads, fresh, version="demo")


def live_view(cache: ProductCache) -> View:
    fresh = {k: cache.freshness(k) for k in PRODUCTS}
    payloads = {k: cache.entry(k).payload for k in PRODUCTS if cache.entry(k).payload is not None}
    if any(k not in payloads for k in CORE):
        # never had live data for a core product: serve the saved sample, clearly labelled
        v = sample_view(note="Live NOAA feed unavailable. Showing saved sample data.")
        v.feed_down = True
        return v
    version = "live-" + "-".join(str(cache.entry(k).version) for k in PRODUCTS)
    return View("live", "Live", now_utc(), False, payloads, fresh, version=version)


def window_bounds(view: View, window: str) -> tuple[datetime, datetime]:
    hours = {"6h": 6, "24h": 24, "3d": 72, "7d": 168}[window]
    end = view.as_of
    return end - timedelta(hours=hours), end
