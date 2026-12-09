"""NOAA space weather scale thresholds.

Used ONLY for derived values (chart colouring, flare class from flux). Official R/S/G levels
always come from NOAA (noaa-scales.json or the "NOAA Scale:" line of an alert) and are never
recomputed here. Source: https://www.swpc.noaa.gov/noaa-scales-explanation
"""

from __future__ import annotations

import math

LEVEL_NAMES = {1: "Minor", 2: "Moderate", 3: "Strong", 4: "Severe", 5: "Extreme"}

# R scale: GOES 0.1-0.8 nm peak flux (W/m^2). R1=M1, R2=M5, R3=X1, R4=X10, R5=X20
R_THRESHOLDS = [(5, 2e-3), (4, 1e-3), (3, 1e-4), (2, 5e-5), (1, 1e-5)]
# S scale: >=10 MeV integral proton flux (pfu)
S_THRESHOLDS = [(5, 1e5), (4, 1e4), (3, 1e3), (2, 1e2), (1, 1e1)]

FLARE_CLASSES = [("X", 1e-4), ("M", 1e-5), ("C", 1e-6), ("B", 1e-7), ("A", 1e-8)]


def level_name(level: int | None) -> str:
    if not level:
        return "None"
    return LEVEL_NAMES.get(level, "Unknown")


def flare_class(flux: float | None) -> str | None:
    """GOES long-channel flux -> class string like 'M1.3'. Truncates (never rounds up across a band)."""
    if flux is None or not math.isfinite(flux) or flux <= 0:
        return None
    for letter, base in FLARE_CLASSES:
        if flux >= base:
            mult = math.floor(flux / base * 10 + 1e-9) / 10
            return f"{letter}{mult:.1f}"
    return f"A{math.floor(flux / 1e-8 * 10) / 10:.1f}"


def flare_letter(flux: float | None) -> str | None:
    c = flare_class(flux)
    return c[0] if c else None


def r_level_from_flux(flux: float | None) -> int:
    if flux is None:
        return 0
    for level, thr in R_THRESHOLDS:
        if flux >= thr:
            return level
    return 0


def s_level_from_pfu(pfu: float | None) -> int:
    if pfu is None:
        return 0
    for level, thr in S_THRESHOLDS:
        if pfu >= thr:
            return level
    return 0


def g_level_from_kp(kp: float | None) -> int:
    """Kp -> G level as NOAA labels it: G1..G5 = Kp 5..9.

    NOAA's own 3-day forecast tables label Kp 4.67 (5-) as G1 and 8.67 (9-) as G5, so a
    third-step value counts toward the next integer. Kp is quantised to thirds first.
    """
    if kp is None or not math.isfinite(kp):
        return 0
    thirds = round(kp * 3) / 3
    k = math.floor(thirds + 1 / 3 + 1e-6)
    return max(0, min(5, k - 4))
