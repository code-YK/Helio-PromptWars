"""Save raw snapshots of every live NOAA SWPC product used by Helio.

Run:  uv run python scripts/fetch_samples.py
Writes byte-for-byte copies to data/samples/ plus a manifest with fetch times.
These power data_mode=sample (offline fallback).
"""

from __future__ import annotations

import json
import sys
from datetime import UTC, datetime
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.snapshots import write_snapshot  # noqa: E402
from app.sources.noaa import PRODUCTS, SWPC_BASE  # noqa: E402

OUT = Path(__file__).resolve().parents[1] / "data" / "samples"


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, dict] = {}
    with httpx.Client(timeout=60, follow_redirects=True) as client:
        for key, product in PRODUCTS.items():
            url = SWPC_BASE + product.path
            try:
                r = client.get(url)
                r.raise_for_status()
            except httpx.HTTPError as exc:
                print(f"FAIL {key}: {exc}")
                manifest[key] = {"url": url, "ok": False, "error": str(exc)}
                continue
            write_snapshot(OUT / product.filename, r.content)
            manifest[key] = {
                "url": url,
                "ok": True,
                "file": product.filename + ".gz",
                "bytes": len(r.content),
                "fetched_at": datetime.now(UTC).isoformat(timespec="seconds"),
            }
            print(f"ok   {key:<14} {len(r.content):>9} B  {product.path}")
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
