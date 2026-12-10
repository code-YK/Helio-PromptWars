"""AI paths for /api/explain and /api/chat. Every failure (disabled, no key, timeout, quota,
provider outage, malformed output, validator rejection) falls back silently to rule text."""

from __future__ import annotations

import logging
import os

from ..ask import ChatReply, ChatSource, ContextItem, deterministic_answer
from ..models import Explanation, ImpactItem
from ..timeutil import parse_utc
from .cache import LLMCache
from .chains import ChatOut, ExplainOut, run_structured, run_text
from .factory import LLMUnavailable, build_chat_model
from .prompts import PROMPT_VERSION
from .validator import levels_in, times_in, validate_answer, validate_explanation

log = logging.getLogger("helio.llm")

# LangSmith tracing stays off unless explicitly enabled
os.environ.setdefault("LANGSMITH_TRACING", "false")
os.environ.setdefault("LANGCHAIN_TRACING_V2", "false")

AI_LABEL = "AI-simplified explanation, not an official forecast"
AUDIENCE_STYLE = {
    "general": "the general public. Clear, calm, plain words.",
    "child": "a curious 10-year-old. Very short sentences, everyday words, no jargon.",
    "student": "a secondary-school student. Friendly and precise; terms like magnetosphere and ionosphere are fine.",
    "ham": "an amateur (ham) radio operator. You may refer to HF bands and propagation; stay cautious.",
}
LANGUAGE = {"en": "English", "hi": "Hindi (Devanagari script), keeping level codes and digits in Latin/ASCII"}

FALLBACK_REASON = {
    "hi": "Hindi text needs the AI layer, which isn't available right now. Showing the reviewed English text.",
    "audience": "Audience versions need the AI layer, which isn't available right now. Showing the reviewed text.",
}

_cache = LLMCache()


def set_cache(c: LLMCache) -> None:
    global _cache
    _cache = c


def _fallback(rule: Explanation, lang: str, audience: str) -> Explanation:
    reason = FALLBACK_REASON["hi"] if lang != "en" else (FALLBACK_REASON["audience"] if audience != "general" else None)
    return rule.model_copy(update={"fallback_reason": reason})


async def explain_ai(rule: Explanation, *, target_id: str, event_type: str, level_name: str, issue_time: str | None,
                     source: str, audience: str, lang: str, enabled: bool) -> Explanation:
    """Reword `rule` for the audience/language. Returns `rule` unchanged on any problem."""
    if audience == "general" and lang == "en":
        return rule  # the default view is always reviewed rule text
    if not enabled or rule.scale is None or not rule.items:
        return _fallback(rule, lang, audience)
    try:
        model, tc = build_chat_model("explain")
    except LLMUnavailable as exc:
        log.info("explain fallback: %s", exc)
        return _fallback(rule, lang, audience)

    key = LLMCache.key(target_id, audience, lang, PROMPT_VERSION, tc.model_id)
    hit = _cache.get(key)
    if hit:
        return Explanation.model_validate(hit)

    level_code = f"{rule.scale}{rule.level}"
    t = parse_utc(issue_time)
    hm = f"{t:%H:%M}" if t else None
    inputs = {
        "language": LANGUAGE[lang],
        "audience_style": AUDIENCE_STYLE[audience],
        "event_type": event_type,
        "level_code": level_code,
        "level_name": level_name,
        "issue_time": f"{t:%Y-%m-%d %H:%M} UTC" if t else "not given",
        "source": source,
        "rule_summary": rule.summary,
        "items": "\n".join(f"{i.impact_id}: {i.text}" for i in rule.items),
    }
    try:
        out: ExplainOut = await run_structured("explain", model, ExplainOut, inputs, tc.timeout_s + 2, tc.structured_method)
    except Exception as exc:  # noqa: BLE001 - timeout, quota, outage, parse failure: all fall back
        log.info("explain fallback (model error): %s: %s", type(exc).__name__, exc)
        return _fallback(rule, lang, audience)

    allowed_levels = {level_code}
    allowed_times = {hm} if hm else set()
    verdict = validate_explanation(
        out.summary, [(i.impact_id, i.text) for i in out.items], lang=lang,
        allowed_levels=allowed_levels, allowed_times=allowed_times, expected_ids=[i.impact_id for i in rule.items],
    )
    if not verdict.ok:
        log.info("explain fallback (validator): %s", verdict.problems)
        return _fallback(rule, lang, audience)

    by_id = {i.impact_id: i for i in rule.items}
    items = [
        ImpactItem(impact_id=i.impact_id, system=by_id[i.impact_id].system, system_label=by_id[i.impact_id].system_label,
                   text=i.text.strip(), source_url=by_id[i.impact_id].source_url, provenance="explanation_ai")
        for i in out.items
    ]
    exp = rule.model_copy(update={"summary": out.summary.strip(), "items": items, "provenance": "explanation_ai",
                                  "label": AI_LABEL, "fallback_reason": None})
    _cache.set(key, exp.model_dump())
    return exp


async def chat_ai(question: str, items: list[ContextItem], lang: str, enabled: bool, mode_note: str | None = None) -> ChatReply:
    """Reword an answer from the retrieved context. Deterministic answer on any problem."""
    base = deterministic_answer(question, items)
    if not enabled or not items:
        return base
    try:
        model, tc = build_chat_model("chat")
    except LLMUnavailable:
        return base
    context = "\n".join(f"[{i.id}] {i.text}" for i in items)
    try:
        out: ChatOut = await run_structured("chat", model, ChatOut,
                                            {"language": LANGUAGE.get(lang, "English"), "context": context, "question": question},
                                            tc.timeout_s + 2, tc.structured_method)
    except Exception as exc:  # noqa: BLE001
        log.info("chat fallback (model error): %s", exc)
        return base
    if not out.found:
        return base
    ids = {i.id for i in items}
    allowed_levels = set().union(*(levels_in(i.text) for i in items))
    allowed_times = set().union(*(times_in(i.text) for i in items))
    verdict = validate_answer(out.answer, lang=lang, allowed_levels=allowed_levels, allowed_times=allowed_times)
    if not verdict.ok or not out.source_ids or not set(out.source_ids) <= ids:
        log.info("chat fallback (validator): %s %s", verdict.problems, out.source_ids)
        return base
    used = [i for i in items if i.id in set(out.source_ids)]
    answer = out.answer.strip()
    # the model may drop "not current conditions": restate it in code whenever snapshot data was used
    if mode_note and any(i.id.startswith(("snapshot:", "meaning:")) for i in used):
        answer = f"{mode_note} {answer}"
    return ChatReply(kind="answer", answer=answer, provenance="explanation_ai", label=AI_LABEL,
                     sources=[ChatSource(id=i.id, label=i.label, url=i.url) for i in used])


async def translate_ai(text: str, lang: str, enabled: bool) -> str | None:
    """Translate approved English text (used for Hindi chat answers). None on any problem."""
    if not enabled or lang == "en":
        return None
    try:
        model, tc = build_chat_model("translate")
        out = await run_text("translate", model, {"language": LANGUAGE[lang], "text": text}, tc.timeout_s + 2)
    except Exception:  # noqa: BLE001
        return None
    v = validate_answer(out, lang=lang, allowed_levels=levels_in(text), allowed_times=times_in(text))
    return out.strip() if v.ok else None
