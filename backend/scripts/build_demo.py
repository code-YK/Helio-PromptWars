"""Build the "active day" demo dataset from real archived data (May 2024 G5 storm).

Run:  uv run --group data python scripts/build_demo.py

Every value comes from an archive, not memory:
  alerts.json                 Internet Archive snapshot of NOAA SWPC alerts.json, 2024-05-11 00:44:37 UTC
  noaa-scales.json            Internet Archive snapshot of noaa-scales.json (only if one is reachable)
  3-day-forecast.txt          NOAA SWPC 3-day forecast issued 2024-05-11 0030 UTC (NCEI archive)
  noaa-planetary-k-index.json NOAA estimated planetary Kp from SWPC Daily Space Weather Indices (NCEI)
  xrays-7-day.json            GOES-16 XRS-B 1-minute science flux, NOAA NCEI
  xray-flares-7-day.json      XRA events from SWPC Solar Event Reports (NCEI)
  propagated-solar-wind.json  NASA OMNI 1-minute solar wind (bow-shock shifted), SPDF
  rtsw_wind_1m.json / rtsw_mag_1m.json  last 24 h of the same OMNI data in the live product shape

Files are written in the same shape as the live products so one parser serves all modes.
"""

from __future__ import annotations

import json
import re
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.snapshots import write_snapshot  # noqa: E402

OUT = ROOT / "data" / "demo"
RAW = ROOT / ".cache" / "demo_raw"  # large downloads, not committed

ANCHOR = datetime(2024, 5, 11, 0, 44, 37, tzinfo=UTC)  # alerts.json snapshot time
START = ANCHOR - timedelta(days=7)

NCEI_DAILY = "https://www.ngdc.noaa.gov/stp/space-weather/swpc-products/daily_reports"
GOES = "https://data.ngdc.noaa.gov/platforms/solar-space-observing-satellites/goes/goes16/l2/data/xrsf-l2-avg1m_science"
OMNI = "https://spdf.gsfc.nasa.gov/pub/data/omni/high_res_omni/monthly_1min/omni_min202405.asc"
WAYBACK = "http://web.archive.org/web/{ts}id_/https://services.swpc.noaa.gov{path}"

client = httpx.Client(timeout=180, follow_redirects=True)


def get(url: str, cache_name: str | None = None, retries: int = 3) -> bytes:
    if cache_name:
        p = RAW / cache_name
        if p.exists():
            return p.read_bytes()
    last: Exception | None = None
    for _ in range(retries):
        try:
            r = client.get(url)
            r.raise_for_status()
            if cache_name:
                RAW.mkdir(parents=True, exist_ok=True)
                (RAW / cache_name).write_bytes(r.content)
            return r.content
        except httpx.HTTPError as exc:
            last = exc
    raise RuntimeError(f"failed {url}: {last}")


def iso(dt: datetime, z: bool = True) -> str:
    s = dt.strftime("%Y-%m-%dT%H:%M:%S")
    return s + "Z" if z else s


def days() -> list[datetime]:
    d = START.replace(hour=0, minute=0, second=0)
    out = []
    while d <= ANCHOR:
        out.append(d)
        d += timedelta(days=1)
    return out


def build_alerts(manifest: dict) -> None:
    raw = get(WAYBACK.format(ts="20240511004437", path="/products/alerts.json"), "alerts.json")
    data = json.loads(raw)
    write_snapshot(OUT / "alerts.json", raw)
    manifest["alerts"] = {
        "source": "Internet Archive snapshot of https://services.swpc.noaa.gov/products/alerts.json",
        "snapshot": "2024-05-11T00:44:37Z",
        "count": len(data),
    }


def build_scales(manifest: dict) -> None:
    try:
        avail = client.get(
            "https://archive.org/wayback/available",
            params={"url": "services.swpc.noaa.gov/products/noaa-scales.json", "timestamp": "20240511004437"},
        ).json()
        snap = avail["archived_snapshots"]["closest"]
        ts = snap["timestamp"]
        snap_time = datetime.strptime(ts, "%Y%m%d%H%M%S").replace(tzinfo=UTC)
        if abs((snap_time - ANCHOR).total_seconds()) > 6 * 3600:
            raise RuntimeError(f"closest snapshot {ts} too far from anchor")
        raw = get(WAYBACK.format(ts=ts, path="/products/noaa-scales.json"), "noaa-scales.json")
        json.loads(raw)
        write_snapshot(OUT / "noaa-scales.json", raw)
        manifest["scales"] = {"source": "Internet Archive snapshot of noaa-scales.json", "snapshot": iso(snap_time)}
    except Exception as exc:  # noqa: BLE001
        print(f"scales snapshot unavailable: {exc}")
        manifest["scales"] = {
            "source": None,
            "note": "No archived noaa-scales.json near the anchor; the API falls back to the "
            "NOAA Scale line quoted in the latest archived alert of each type.",
        }


def build_forecast(manifest: dict) -> None:
    raw = get(f"{NCEI_DAILY}/3day_forecast/2024/05/202405110030three_day_forecast.txt", "3day.txt")
    write_snapshot(OUT / "3-day-forecast.txt", raw)
    manifest["forecast_3day"] = {"source": "NOAA SWPC 3-day forecast issued 2024 May 11 0030 UTC (NCEI archive)"}


def build_kp(manifest: dict) -> None:
    rows = []
    for d in days():
        txt = get(
            f"{NCEI_DAILY}/space_weather_indices/{d:%Y/%m}/{d:%Y%m%d}dayind.txt", f"{d:%Y%m%d}dayind.txt"
        ).decode()
        lines = txt.splitlines()
        idx = next(i for i, ln in enumerate(lines) if "Planetary" in ln and "Estimated" not in ln and "---" in ln)
        # numeric row shares a line with College: "A  k*8   A  Kp*8"; planetary is the last 9 fields
        nums = None
        for ln in lines[idx + 1 : idx + 5]:
            parts = ln.split()
            if len(parts) >= 9 and not ln.startswith("#"):
                nums = ["", *parts[-9:]]
                break
        if nums is None:
            raise RuntimeError(f"no planetary K row in {d:%Y%m%d}")
        a_index = int(nums[1]) if nums[1].lstrip("-").isdigit() else None
        for slot, kp in enumerate(nums[2:]):
            t = d + timedelta(hours=3 * slot)
            if t < START or t + timedelta(hours=3) > ANCHOR:
                continue
            kpv = float(kp)
            if kpv < 0:
                continue
            rows.append({"time_tag": iso(t, z=False), "Kp": kpv, "a_running": a_index, "station_count": None})
    write_snapshot(OUT / "noaa-planetary-k-index.json", json.dumps(rows).encode())
    manifest["kp"] = {
        "source": "NOAA SWPC Daily Space Weather Indices (dayind.txt), Estimated Planetary K, NCEI archive",
        "rows": len(rows),
        "max": max(r["Kp"] for r in rows),
    }


def build_xrays(manifest: dict) -> None:
    import h5py
    import numpy as np

    epoch = datetime(2000, 1, 1, 12, tzinfo=UTC)
    rows = []
    for d in days():
        name = f"sci_xrsf-l2-avg1m_g16_d{d:%Y%m%d}_v2-2-2.nc"
        get(f"{GOES}/{d:%Y/%m}/{name}", name)
        with h5py.File(RAW / name) as f:
            t = f["time"][:]
            flux = f["xrsb_flux"][:]
            flag = f["xrsb_flag"][:]
        for ti, fx, fl in zip(t, flux, flag, strict=True):
            ts = epoch + timedelta(seconds=float(ti))
            if ts < START or ts > ANCHOR or not np.isfinite(fx) or fx <= 0 or fl != 0:
                continue
            rows.append(
                {"time_tag": iso(ts.replace(microsecond=0)), "satellite": 16, "flux": float(fx), "energy": "0.1-0.8nm"}
            )
    write_snapshot(OUT / "xrays-7-day.json", json.dumps(rows).encode())
    peak = max(rows, key=lambda r: r["flux"])
    manifest["xrays"] = {
        "source": "GOES-16 XRS L2 1-minute science data (xrsf-l2-avg1m v2-2-2), NOAA NCEI",
        "rows": len(rows),
        "peak": peak,
    }


EVENT_RE = re.compile(
    r"^(?P<ev>\d+)\s+\+?\s+(?P<b>[B\d]\d{3})\s+(?P<m>[B\d]{4}|////)\s+(?P<e>[A\d]\d{3}|////)\s+(?P<obs>G\d\d)\s+\d\s+XRA\s+1-8A\s+(?P<cls>[ABCMX]\d\.\d)"
)


def build_flares(manifest: dict) -> None:
    rows = []
    for d in days():
        txt = get(f"{NCEI_DAILY}/solar_event_reports/{d:%Y/%m}/{d:%Y%m%d}events.txt", f"{d:%Y%m%d}events.txt")
        for ln in txt.decode().splitlines():
            m = EVENT_RE.match(ln)
            if not m:
                continue

            def t(hhmm: str) -> str | None:
                hhmm = hhmm.lstrip("AB")
                if not hhmm.isdigit():
                    return None
                return iso(d + timedelta(hours=int(hhmm[:2]), minutes=int(hhmm[2:])))

            begin, peak, end = t(m["b"]), t(m["m"]), t(m["e"])
            if peak is None or datetime.fromisoformat(peak) > ANCHOR or datetime.fromisoformat(peak) < START:
                continue
            rows.append(
                {
                    "time_tag": begin,
                    "begin_time": begin,
                    "max_time": peak,
                    "max_class": m["cls"],
                    "end_time": end,
                    "satellite": int(m["obs"][1:]),
                }
            )
    write_snapshot(OUT / "xray-flares-7-day.json", json.dumps(rows).encode())
    manifest["flares"] = {"source": "NOAA SWPC Solar Event Reports (events.txt) XRA lines, NCEI archive", "rows": len(rows)}


def build_wind(manifest: dict) -> None:
    raw = get(OMNI, "omni_min202405.asc").decode()
    header = ["time_tag", "speed", "density", "temperature", "bx", "by", "bz", "bt", "vx", "vy", "vz", "propagated_time_tag"]
    rows: list[list] = [header]
    wind_rt, mag_rt = [], []

    def val(s: str, fill: float) -> float | None:
        v = float(s)
        return None if v >= fill else v

    for ln in raw.splitlines():
        p = ln.split()
        if len(p) < 27:
            continue
        ts = datetime(int(p[0]), 1, 1, tzinfo=UTC) + timedelta(days=int(p[1]) - 1, hours=int(p[2]), minutes=int(p[3]))
        if ts < START or ts > ANCHOR:
            continue
        # OMNI 1-min columns (1-based): 14 |B|, 15-17 Bx,By,Bz GSE, 18-19 By,Bz GSM, 22 speed, 23-25 Vx,Vy,Vz, 26 density, 27 temperature
        bt, bx = val(p[13], 9999), val(p[14], 9999)
        by_gsm, bz_gsm = val(p[17], 9999), val(p[18], 9999)
        speed = val(p[21], 99999)
        vx, vy, vz = val(p[22], 99999), val(p[23], 99999), val(p[24], 99999)
        dens, temp = val(p[25], 999), val(p[26], 9999999)
        if speed is None and bz_gsm is None:
            continue
        rows.append([iso(ts), speed, dens, temp, bx, by_gsm, bz_gsm, bt, vx, vy, vz, iso(ts)])
        if ts > ANCHOR - timedelta(days=1):
            wind_rt.append({"time_tag": iso(ts, z=False), "active": True, "source": "OMNI", "proton_speed": speed, "proton_density": dens, "proton_temperature": temp})
            mag_rt.append({"time_tag": iso(ts, z=False), "active": True, "source": "OMNI", "bt": bt, "bz_gsm": bz_gsm, "by_gsm": by_gsm, "bx_gsm": bx})
    write_snapshot(OUT / "propagated-solar-wind.json", json.dumps(rows).encode())
    # live rtsw products are newest-first
    write_snapshot(OUT / "rtsw_wind_1m.json", json.dumps(wind_rt[::-1]).encode())
    write_snapshot(OUT / "rtsw_mag_1m.json", json.dumps(mag_rt[::-1]).encode())
    speeds = [r[1] for r in rows[1:] if r[1] is not None]
    bzs = [r[6] for r in rows[1:] if r[6] is not None]
    manifest["wind"] = {
        "source": "NASA/GSFC OMNI 1-minute (SPDF), solar wind time-shifted to the bow-shock nose; "
        "built from DSCOVR/ACE/Wind measurements",
        "rows": len(rows) - 1,
        "speed_max": max(speeds),
        "bz_min": min(bzs),
    }


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    manifest: dict = {
        "data_mode": "demo",
        "label": "Archived NOAA data from the May 2024 G5 geomagnetic storm",
        "anchor_utc": iso(ANCHOR),
        "window_start_utc": iso(START),
        "synthetic": False,
        "built_at": iso(datetime.now(UTC).replace(microsecond=0)),
    }
    for step in (build_alerts, build_scales, build_forecast, build_kp, build_xrays, build_flares, build_wind):
        print(f"-> {step.__name__}")
        step(manifest)
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    sys.exit(main())
