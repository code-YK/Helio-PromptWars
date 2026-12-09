"""Hand-written content: impact library, glossary, quiz bank. Loaded once from data/*.yaml."""

from __future__ import annotations

import random
from functools import lru_cache
from typing import Any

import yaml

from .config import DATA_DIR
from .models import ImpactItem


@lru_cache
def impacts() -> dict[str, Any]:
    return yaml.safe_load((DATA_DIR / "impacts.yaml").read_text(encoding="utf-8"))


@lru_cache
def glossary() -> list[dict[str, Any]]:
    return yaml.safe_load((DATA_DIR / "glossary.yaml").read_text(encoding="utf-8"))["terms"]


@lru_cache
def quiz_bank() -> list[dict[str, Any]]:
    return yaml.safe_load((DATA_DIR / "quiz.yaml").read_text(encoding="utf-8"))["questions"]


def _level_entry(scale: str, level: int | None) -> dict[str, Any] | None:
    lib = impacts()
    sc = lib["scales"].get(scale)
    if sc is None:
        return None
    return sc["levels"].get(int(level or 0))


def meaning(scale: str, level: int | None) -> str | None:
    e = _level_entry(scale, level)
    return e["meaning"] if e else None


def summary(scale: str, level: int | None) -> str | None:
    e = _level_entry(scale, level)
    return e["summary"] if e else None


def impact_items(scale: str, level: int | None) -> list[ImpactItem]:
    lib = impacts()
    e = _level_entry(scale, level)
    if not e:
        return []
    out = []
    for system, entry in e.get("impacts", {}).items():
        out.append(
            ImpactItem(
                impact_id=f"{scale}{int(level or 0)}.{system}",
                system=system,
                system_label=lib["systems"][system],
                text=entry["text"],
                source_url=lib["sources"][entry["src"]],
            )
        )
    return out


def impact_matrix(levels: dict[str, int | None]) -> dict[str, Any]:
    """Systems x scales grid for the given current levels. Cells are None when a scale
    doesn't typically touch that system."""
    lib = impacts()
    rows = []
    cells_by_scale = {s: {i.system: i for i in impact_items(s, lvl)} for s, lvl in levels.items()}
    for system, label in lib["systems"].items():
        rows.append(
            {
                "system": system,
                "label": label,
                "cells": {s: (cells_by_scale[s][system].model_dump() if system in cells_by_scale[s] else None) for s in levels},
            }
        )
    return {
        "levels": levels,
        "rows": rows,
        "standing_note": lib["standing_note"],
        "radiation_disclaimer": lib["radiation_disclaimer"],
        "scale_names": {s: lib["scales"][s]["name"] for s in levels},
        "provenance": "explanation_rule",
    }


def quiz(n: int = 5, seed: int | None = None) -> list[dict[str, Any]]:
    bank = quiz_bank()
    rng = random.Random(seed)
    return rng.sample(bank, k=min(n, len(bank)))
