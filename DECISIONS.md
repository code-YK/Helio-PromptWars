# Decisions

A running log of choices made while building Helio. Newest phase at the bottom.

## Phase 0 — recon (2026-12-09)

### Endpoint verification
Every path was requested against `https://services.swpc.noaa.gov` on 2026-12-09.

| Use | Path | Result |
|---|---|---|
| Alerts, watches, warnings | `/products/alerts.json` | 200. Array of `{product_id, issue_datetime, message}`. 41 items. |
| Official scales | `/products/noaa-scales.json` | 200. Object keyed `-1` (past 24 h max), `0` (current), `1..3` (today + next 2 days: R/S probabilities and predicted G). |
| Kp (observed, 3-hourly) | `/products/noaa-planetary-k-index.json` | 200. **Now an array of objects** `{time_tag, Kp, a_running, station_count}`; older docs show array-of-arrays. Parser accepts both. |
| Kp forecast | `/products/noaa-planetary-k-index-forecast.json` | 200. Objects `{time_tag, kp, observed: observed/estimated/predicted, noaa_scale}`. |
| GOES X-ray | `/json/goes/primary/xrays-{6-hour,1-day,3-day,7-day}.json` | 200. Two rows per minute (`0.05-0.4nm`, `0.1-0.8nm`). 7-day is 4.5 MB. |
| Flare list | `/json/goes/primary/xray-flares-7-day.json`, `xray-flares-latest.json` | 200. |
| Protons | `/json/goes/primary/integral-protons-{6-hour,1-day,3-day,7-day}.json` | 200. Energies `>=1, 5, 10, 30, 50, 100, 500 MeV`. |
| Solar wind (spec paths) | `/products/solar-wind/plasma-*.json`, `mag-*.json` | **404, retired.** |
| Solar wind, latest | `/json/rtsw/rtsw_wind_1m.json`, `rtsw_mag_1m.json` | 200. ~24 h, newest first, several spacecraft (`SOLAR1`, `ACE`, `IMAP`); only `active: true` rows are used. |
| Solar wind, 7 days | `/products/geospace/propagated-solar-wind.json` | 200. Header row + rows; speed, density, Bz etc. Used for 3d/7d charts. |
| 3-day outlook | `/text/3-day-forecast.txt` | 200. |

Alert messages contain an explicit `NOAA Scale: G1 - Minor` line on scale-bearing products. We read the level from that line and never recompute it.

### Samples
`backend/scripts/fetch_samples.py` saves byte-for-byte copies of every product to `backend/data/samples/` (~10 MB, kept raw on purpose so the parsers are tested against real payloads). This is `data_mode=sample`.

### Demo dataset: May 2024 G5 storm, all real
Anchor time **2024-05-11 00:44:37 UTC**, the moment of an archived copy of NOAA's own `alerts.json`. Window is the 7 days before it. Built by `backend/scripts/build_demo.py`; sources recorded in `backend/data/demo/manifest.json`:

- `alerts.json`: Internet Archive snapshot of SWPC `alerts.json` (178 real messages, including K09A G5 Extreme).
- `noaa-scales.json`: Internet Archive snapshot taken at 01:21:48 UTC, 37 min after the anchor (closest available). Shows past-24 h G5/R3/S2, current G4/R3/S0. The UI prints the snapshot's own timestamp.
- `3-day-forecast.txt`: SWPC forecast issued 2024-05-11 0030 UTC (NCEI archive).
- Kp: NOAA "Estimated Planetary K" from SWPC Daily Space Weather Indices (NCEI). Max 9.00.
- X-ray: GOES-16 XRS-B 1-minute science data (NCEI). Peak 4.46e-4 W/m² (X4.5) at 2024-05-06 06:35 UTC; flagged samples dropped.
- Flare list: XRA lines from SWPC Solar Event Reports (NCEI).
- Solar wind: NASA OMNI 1-minute (SPDF). Not NOAA, but it's the standard archive of DSCOVR/ACE/Wind data, time-shifted to the bow shock. Labelled as OMNI wherever shown. Max speed 805 km/s, min Bz −47.9 nT.

So nothing in demo mode is synthetic; the UI still labels it **DEMO DATA, archived May 2024**. The synthetic-data path is not needed.

The SWPC FTP host (`ftp.swpc.noaa.gov`) timed out from here; NCEI mirrors the same reports.

### Tooling
- `uv` wasn't installed; I installed it with pip. Backend pins Python 3.12 through `.python-version` (uv downloads it). The system Python is 3.13.
- No `ffmpeg`, and no Bisect recording in `docs/reference/`, so the written description is the only reference.
