"""NOAA SWPC product registry and async fetcher.

Every path below was verified with a real request on 2026-12-09 (see DECISIONS.md).
The older /products/solar-wind/*.json paths return 404; solar wind now comes from
/json/rtsw/ (latest, ~24 h) and /products/geospace/propagated-solar-wind.json (7 days).
"""

from __future__ import annotations

from dataclasses import dataclass

import httpx

SWPC_BASE = "https://services.swpc.noaa.gov"
SWPC_HOME = "https://www.swpc.noaa.gov"


@dataclass(frozen=True)
class Product:
    path: str
    filename: str
    kind: str  # "json" | "text"
    ttl_s: int  # how often we refresh it


PRODUCTS: dict[str, Product] = {
    "alerts": Product("/products/alerts.json", "alerts.json", "json", 60),
    "scales": Product("/products/noaa-scales.json", "noaa-scales.json", "json", 60),
    "kp": Product("/products/noaa-planetary-k-index.json", "noaa-planetary-k-index.json", "json", 300),
    "kp_forecast": Product(
        "/products/noaa-planetary-k-index-forecast.json", "noaa-planetary-k-index-forecast.json", "json", 600
    ),
    "xrays_7d": Product("/json/goes/primary/xrays-7-day.json", "xrays-7-day.json", "json", 300),
    "xrays_6h": Product("/json/goes/primary/xrays-6-hour.json", "xrays-6-hour.json", "json", 60),
    "flares_7d": Product("/json/goes/primary/xray-flares-7-day.json", "xray-flares-7-day.json", "json", 300),
    "protons_6h": Product(
        "/json/goes/primary/integral-protons-6-hour.json", "integral-protons-6-hour.json", "json", 120
    ),
    "wind_rtsw": Product("/json/rtsw/rtsw_wind_1m.json", "rtsw_wind_1m.json", "json", 60),
    "mag_rtsw": Product("/json/rtsw/rtsw_mag_1m.json", "rtsw_mag_1m.json", "json", 60),
    "wind_7d": Product(
        "/products/geospace/propagated-solar-wind.json", "propagated-solar-wind.json", "json", 300
    ),
    "forecast_3day": Product("/text/3-day-forecast.txt", "3-day-forecast.txt", "text", 1800),
}

SOURCE_LINKS = {
    "alerts": f"{SWPC_HOME}/products/alerts-watches-and-warnings",
    "scales": f"{SWPC_HOME}/noaa-scales-explanation",
    "kp": f"{SWPC_HOME}/products/planetary-k-index",
    "xrays": f"{SWPC_HOME}/products/goes-x-ray-flux",
    "protons": f"{SWPC_HOME}/products/goes-proton-flux",
    "wind": f"{SWPC_HOME}/products/real-time-solar-wind",
    "forecast": f"{SWPC_HOME}/products/3-day-forecast",
}


async def fetch_product(client: httpx.AsyncClient, key: str) -> bytes:
    product = PRODUCTS[key]
    r = await client.get(SWPC_BASE + product.path)
    r.raise_for_status()
    return r.content
