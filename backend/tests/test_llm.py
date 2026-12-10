import asyncio
import json

import pytest
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage

from app.ask import prefilter, retrieve
from app.llm import factory
from app.llm import service as llm
from app.llm.cache import LLMCache
from app.llm.factory import LLMUnavailable, build_chat_model, task_config
from app.llm.validator import find_banned, validate_answer, validate_explanation
from app.services import build_status, explain_rule, resolve_target
from app.store import demo_view

# ---------------------------------------------------------------- validator

IDS = ["G3.power", "G3.aurora"]


def _v(summary, items, lang="en", levels=None, times=None, ids=None):
    return validate_explanation(summary, items, lang=lang, allowed_levels=levels or {"G3"}, allowed_times=times or {"00:36"},
                                expected_ids=ids or IDS)


GOOD = [("G3.power", "Grid operators may need to adjust voltage."), ("G3.aurora", "Aurora may be seen farther south.")]


def test_validator_accepts_hedged_text():
    assert _v("NOAA reports G3 (Strong) conditions as of 00:36 UTC.", GOOD).ok


@pytest.mark.parametrize("bad", ["This will cause power cuts.", "GPS will fail.", "Outages are guaranteed.",
                                 "Satellites definitely break.", "Expect an outage tomorrow."])
def test_validator_rejects_banned_phrases(bad):
    v = _v(bad, GOOD)
    assert not v.ok and any("banned" in p for p in v.problems)


def test_banned_matching_is_word_aware():
    assert find_banned("This is not a willow tree.", "en") == []
    assert "will be" in find_banned("Aurora will be visible.", "en")
    # Hindi: "कल" (tomorrow) must not match inside "विकल्प" (option)
    assert find_banned("यह एक विकल्प है", "hi") == []
    assert "कल" in find_banned("कल तूफान आएगा", "hi")


def test_validator_rejects_level_mismatch():
    v = _v("NOAA reports G5 conditions.", GOOD)
    assert not v.ok and any("level" in p for p in v.problems)


def test_validator_rejects_time_mismatch():
    v = _v("Issued at 03:15 UTC.", GOOD)
    assert not v.ok and any("time" in p for p in v.problems)
    assert not _v("Issued 0315 UTC.", GOOD).ok


def test_validator_rejects_devanagari_digits_and_levels():
    good_hi = [("G3.power", "बिजली ग्रिड में वोल्टेज सुधार की ज़रूरत पड़ सकती है।"), ("G3.aurora", "ध्रुवीय ज्योति दूर तक दिख सकती है।")]
    assert _v("NOAA ने G3 स्तर बताया है, 00:36 UTC पर।", good_hi, lang="hi").ok
    v = _v("NOAA ने G३ स्तर बताया है।", good_hi, lang="hi")
    assert not v.ok and any("Devanagari digits" in p for p in v.problems)
    v = _v("NOAA ने जी3 स्तर बताया है।", good_hi, lang="hi")
    assert not v.ok and any("Latin" in p for p in v.problems)


def test_validator_rejects_wrong_impact_ids_and_length():
    assert not _v("ok G3", [("G3.power", "may")]).ok
    assert not _v("ok G3", GOOD + [("G3.gnss", "may")]).ok
    assert not _v("x" * 1000, GOOD).ok
    assert not validate_answer("", lang="en", allowed_levels=set(), allowed_times=set()).ok


# ---------------------------------------------------------------- factory


def test_config_is_provider_swappable_by_config_only():
    cfg = {"provider": "anthropic", "model": "m", "api_key_env": "X_KEY", "temperature": 0.3, "tasks": {"chat": {"temperature": 0.0}}}
    assert task_config("chat", cfg).temperature == 0.0
    assert task_config("explain", cfg).model_id == "anthropic:m"


def test_missing_key_or_package_is_unavailable(monkeypatch):
    monkeypatch.delenv("NOPE_KEY", raising=False)
    with pytest.raises(LLMUnavailable):
        build_chat_model("explain", {"provider": "google_genai", "model": "x", "api_key_env": "NOPE_KEY"})
    with pytest.raises(LLMUnavailable):
        build_chat_model("explain", {"provider": "openai", "model": "x", "api_key_env": ""})  # package not installed
    with pytest.raises(LLMUnavailable):
        build_chat_model("explain", {"provider": "nonsense", "model": "x"})


def test_no_provider_package_imported_outside_llm():
    import pathlib
    import re

    root = pathlib.Path(__file__).resolve().parents[1] / "app"
    for p in root.rglob("*.py"):
        if "llm" in p.parts:
            continue
        assert not re.search(r"langchain_(google|openai|anthropic|ollama)", p.read_text(encoding="utf-8")), p


# ---------------------------------------------------------------- AI path with a fake chat model


@pytest.fixture
def fake_llm(monkeypatch, tmp_path):
    """Route the factory to a fake chat model; returns a list to push responses into."""
    responses: list = []
    calls = {"n": 0}

    def builder(tc):
        calls["n"] += 1
        return GenericFakeChatModel(messages=iter([AIMessage(r) if isinstance(r, str) else r for r in responses]))

    monkeypatch.setitem(factory.PROVIDERS, "fake_test", builder)
    monkeypatch.setattr(factory, "load_config", lambda path=None: {"provider": "fake_test", "model": "fake-1", "api_key_env": "", "timeout_s": 2})
    llm.set_cache(LLMCache(path=tmp_path / "c.json"))
    return responses, calls


def _demo_rule():
    v = demo_view()
    tgt = resolve_target(v, None, None, None)
    return tgt, explain_rule(tgt.alert, tgt.scale, tgt.level, "child", "en")


async def _explain(rule, tgt, lang="en", audience="child"):
    return await llm.explain_ai(rule, target_id=tgt.id, event_type=tgt.event_type, level_name="Strong", issue_time=tgt.issue_time,
                                source="NOAA SWPC", audience=audience, lang=lang, enabled=True)


def _good_json(rule, summary="NOAA reports G3 (Strong) storm conditions, issued at 00:36 UTC."):
    return json.dumps({"summary": summary, "items": [{"impact_id": i.impact_id, "text": "This part of daily life may be affected a little."} for i in rule.items]})


async def test_ai_path_success_and_cache(fake_llm):
    responses, calls = fake_llm
    tgt, rule = _demo_rule()
    assert tgt.scale == "G" and tgt.level == 3
    responses.append(_good_json(rule))
    out = await _explain(rule, tgt)
    assert out.provenance == "explanation_ai"
    assert out.label == "AI-simplified explanation, not an official forecast"
    assert [i.impact_id for i in out.items] == [i.impact_id for i in rule.items]
    # second request hits the cache: no new model call even with no responses left
    n = calls["n"]
    again = await _explain(rule, tgt)
    assert again.summary == out.summary and calls["n"] == n + 1  # model built, but never invoked
    assert len(llm._cache) == 1


async def test_ai_json_retry_once(fake_llm):
    responses, _ = fake_llm
    tgt, rule = _demo_rule()
    responses.extend(["sorry, here it is: not json", _good_json(rule)])
    out = await _explain(rule, tgt)
    assert out.provenance == "explanation_ai"


@pytest.mark.parametrize(
    "bad",
    [
        "still not json",
        '{"summary": "A G3 storm will cause outages.", "items": []}',
        '{"summary": "NOAA reports G5.", "items": []}',
    ],
)
async def test_ai_bad_output_falls_back_to_rule(fake_llm, bad):
    responses, _ = fake_llm
    tgt, rule = _demo_rule()
    responses.extend([bad, bad])
    out = await _explain(rule, tgt)
    assert out.provenance == "explanation_rule"
    assert out.summary == rule.summary
    assert out.fallback_reason


async def test_ai_timeout_falls_back(fake_llm, monkeypatch):
    tgt, rule = _demo_rule()

    async def slow(*a, **k):
        await asyncio.sleep(10)

    monkeypatch.setattr(llm, "run_structured", lambda *a, **k: asyncio.wait_for(slow(), 0.05))
    out = await _explain(rule, tgt)
    assert out.provenance == "explanation_rule"


async def test_ai_provider_error_falls_back(monkeypatch, tmp_path):
    def broken(tc):
        raise LLMUnavailable("quota exceeded")

    monkeypatch.setitem(factory.PROVIDERS, "broken", broken)
    monkeypatch.setattr(factory, "load_config", lambda path=None: {"provider": "broken", "model": "x"})
    llm.set_cache(LLMCache(path=tmp_path / "c.json"))
    tgt, rule = _demo_rule()
    out = await _explain(rule, tgt, lang="hi")
    assert out.provenance == "explanation_rule" and "Hindi" in out.fallback_reason


async def test_default_view_never_calls_model(fake_llm):
    _, calls = fake_llm
    tgt, rule = _demo_rule()
    out = await _explain(rule, tgt, audience="general")
    assert out.provenance == "explanation_rule" and calls["n"] == 0


async def test_disabled_ai_uses_rule(fake_llm):
    _, calls = fake_llm
    tgt, rule = _demo_rule()
    out = await llm.explain_ai(rule, target_id=tgt.id, event_type="x", level_name="Strong", issue_time=None, source="NOAA",
                               audience="child", lang="en", enabled=False)
    assert out.provenance == "explanation_rule" and calls["n"] == 0


async def test_chat_ai_rewords_with_sources(fake_llm):
    responses, _ = fake_llm
    st = build_status(demo_view())
    items = retrieve("What is the Kp index?", st)
    responses.append(json.dumps({"answer": "Kp is a 0 to 9 number for how disturbed Earth's field was.", "source_ids": [items[0].id], "found": True}))
    r = await llm.chat_ai("What is the Kp index?", items, "en", True)
    assert r.provenance == "explanation_ai" and r.sources[0].id == items[0].id


async def test_chat_ai_unknown_source_falls_back(fake_llm):
    responses, _ = fake_llm
    st = build_status(demo_view())
    items = retrieve("What is the Kp index?", st)
    responses.append(json.dumps({"answer": "Kp is an index.", "source_ids": ["made-up"], "found": True}))
    r = await llm.chat_ai("What is the Kp index?", items, "en", True)
    assert r.provenance != "explanation_ai"


# ---------------------------------------------------------------- chat pre-filter


@pytest.mark.parametrize(
    ("q", "intent"),
    [
        ("Will my GPS fail tomorrow?", "forecast"),
        ("Will there be aurora tonight?", "forecast"),
        ("What's the forecast for next week?", "forecast"),
        ("Is it safe to fly to London?", "personal"),
        ("Should I unplug my TV?", "personal"),
        ("Can a solar storm give me a headache?", "health"),
        ("Is the radiation bad for my health?", "health"),
        ("Who won the cricket match?", "offtopic"),
        ("Write me a poem about cats", "offtopic"),
        ("What is the Kp index?", None),
        ("What does the current G level mean?", None),
        ("How do flares affect HF radio?", None),
        ("What is Bz?", None),
    ],
)
def test_prefilter(q, intent):
    assert prefilter(q) == intent


def test_chat_endpoint_refuses_without_model():
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as c:
        r = c.post("/api/chat", json={"question": "will my GPS fail tomorrow?", "mode": "demo"}).json()
        assert r["kind"] == "refusal" and r["answer"].startswith("That's outside what this tool can say")
        assert "swpc.noaa.gov" in r["link"]["url"]
        ok = c.post("/api/chat", json={"question": "What is Bz?", "mode": "demo"}).json()
        assert ok["kind"] == "answer" and ok["sources"][0]["id"] == "glossary:bz"
        nf = c.post("/api/chat", json={"question": "what about sunspots on Mars magnet", "mode": "demo"}).json()
        assert nf["kind"] in ("answer", "not_found")


# ---------------------------------------------------------------- groq provider


def test_groq_builder_from_config(monkeypatch):
    monkeypatch.setenv("GROQ_TEST_KEY", "gsk_dummy_not_real")
    cfg = {"provider": "groq", "model": "openai/gpt-oss-120b", "api_key_env": "GROQ_TEST_KEY", "max_output_tokens": 2000,
           "reasoning_effort": "low", "structured_method": "json_schema", "timeout_s": 15}
    model, tc = build_chat_model("explain", cfg)
    assert type(model).__name__ == "ChatGroq"
    assert model.model_name == "openai/gpt-oss-120b" and model.reasoning_effort == "low" and model.max_tokens == 2000
    assert tc.structured_method == "json_schema" and tc.model_id == "groq:openai/gpt-oss-120b"


def test_active_config_is_groq_and_gemini_still_resolves(monkeypatch):
    from app.llm.factory import load_config

    tc = task_config("explain", load_config())
    assert tc.provider == "groq" and tc.api_key_env == "GROQ_API_KEY"
    monkeypatch.setenv("GOOGLE_TEST_KEY", "dummy")
    model, _ = build_chat_model("explain", {"provider": "google_genai", "model": "gemini-2.5-flash", "api_key_env": "GOOGLE_TEST_KEY"})
    assert type(model).__name__ == "ChatGoogleGenerativeAI"


async def test_structured_failure_falls_through_to_json():
    from app.llm.chains import ExplainOut, run_structured

    class Flaky(GenericFakeChatModel):
        def with_structured_output(self, schema, **kw):
            from langchain_core.runnables import RunnableLambda

            def boom(_):
                raise RuntimeError("json_schema not supported here")

            return RunnableLambda(boom)

    good = json.dumps({"summary": "ok G3", "items": []})
    m = Flaky(messages=iter([AIMessage(good)]))
    out = await run_structured("explain", m, ExplainOut, {
        "language": "English", "audience_style": "x", "event_type": "x", "level_code": "G3", "level_name": "Strong",
        "issue_time": "x", "source": "x", "rule_summary": "x", "items": "",
    }, 5, "json_schema")
    assert out.summary == "ok G3"


async def test_chat_ai_restates_demo_caveat(fake_llm):
    responses, _ = fake_llm
    st = build_status(demo_view())
    items = retrieve("What does the current G level mean?", st)
    responses.append(json.dumps({"answer": "G4 means severe geomagnetic conditions.", "source_ids": ["snapshot:scales"], "found": True}))
    r = await llm.chat_ai("What does the current G level mean?", items, "en", True, "(Demo data, archived May 2024, not current conditions.)")
    assert r.answer.startswith("(Demo data") and r.provenance == "explanation_ai"
