"""Checks every LLM output before it can be shown. Any failure means: discard and use rule text."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from functools import lru_cache

import yaml

from ..config import DATA_DIR

MAX_SUMMARY = 420
MAX_ITEM = 320
MAX_ANSWER = 700

_LEVEL = re.compile(r"(?<![A-Za-z0-9])([GRS])\s?([0-5])(?![0-9])")
_TIME = re.compile(r"(?<!\d)(\d{1,2}):(\d{2})(?!\d)")
_HHMM_UTC = re.compile(r"(?<!\d)(\d{4})\s*UTC", re.I)
_DEVANAGARI_DIGIT = re.compile(r"[०-९]")
# level code spelled out in Devanagari, e.g. "जी3" or "जी ३"
_DEVANAGARI_LEVEL = re.compile(r"(जी|आर|एस)\s?[0-9०-९]")
_DEVA = "ऀ-ॿ"


@lru_cache
def banned_phrases() -> dict[str, list[str]]:
    data = yaml.safe_load((DATA_DIR / "banned_phrases.yaml").read_text(encoding="utf-8"))
    return {k: [str(p).strip() for p in v if str(p).strip()] for k, v in data.items() if isinstance(v, list)}


def _phrase_regex(phrase: str, lang: str) -> re.Pattern[str]:
    p = re.escape(phrase)
    if lang == "hi":
        return re.compile(rf"(?<![{_DEVA}]){p}(?![{_DEVA}])")
    # English: whole-word start; allow prefixes like "catastroph" to match "catastrophic"
    return re.compile(rf"(?<![A-Za-z]){p}", re.I)


@dataclass
class Verdict:
    ok: bool
    problems: list[str] = field(default_factory=list)

    def fail(self, msg: str) -> None:
        self.ok = False
        self.problems.append(msg)


def find_banned(text: str, lang: str) -> list[str]:
    hits = []
    lists = banned_phrases()
    for lg in {"en", lang}:
        for phrase in lists.get(lg, []):
            if _phrase_regex(phrase, lg).search(text):
                hits.append(phrase)
    return hits


def levels_in(text: str) -> set[str]:
    return {f"{m.group(1)}{m.group(2)}" for m in _LEVEL.finditer(text)}


def times_in(text: str) -> set[str]:
    out = {f"{int(h):02d}:{m}" for h, m in _TIME.findall(text)}
    out |= {f"{t[:2]}:{t[2:]}" for t in _HHMM_UTC.findall(text)}
    return out


def check_text(text: str, lang: str, allowed_levels: set[str], allowed_times: set[str], max_len: int, v: Verdict, where: str) -> None:
    if not text or not text.strip():
        v.fail(f"{where}: empty")
        return
    if len(text) > max_len:
        v.fail(f"{where}: too long ({len(text)} > {max_len})")
    for hit in find_banned(text, lang):
        v.fail(f"{where}: banned phrase '{hit}'")
    extra_levels = levels_in(text) - allowed_levels
    if extra_levels:
        v.fail(f"{where}: level(s) {sorted(extra_levels)} not in input")
    extra_times = times_in(text) - allowed_times
    if extra_times:
        v.fail(f"{where}: time(s) {sorted(extra_times)} not in input")
    if _DEVANAGARI_DIGIT.search(text):
        v.fail(f"{where}: Devanagari digits; numbers must use ASCII digits")
    if _DEVANAGARI_LEVEL.search(text):
        v.fail(f"{where}: level code written in Devanagari; must stay Latin (e.g. G2)")


def validate_explanation(
    summary: str,
    items: list[tuple[str, str]],
    *,
    lang: str,
    allowed_levels: set[str],
    allowed_times: set[str],
    expected_ids: list[str],
) -> Verdict:
    v = Verdict(ok=True)
    check_text(summary, lang, allowed_levels, allowed_times, MAX_SUMMARY, v, "summary")
    ids = [i for i, _ in items]
    if sorted(ids) != sorted(expected_ids):
        v.fail(f"impact_ids {sorted(ids)} != expected {sorted(expected_ids)}")
    for iid, text in items:
        check_text(text, lang, allowed_levels, allowed_times, MAX_ITEM, v, f"item {iid}")
    return v


def validate_answer(answer: str, *, lang: str, allowed_levels: set[str], allowed_times: set[str]) -> Verdict:
    v = Verdict(ok=True)
    check_text(answer, lang, allowed_levels, allowed_times, MAX_ANSWER, v, "answer")
    return v
