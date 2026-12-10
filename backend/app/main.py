"""Helio. API — FastAPI entry point.

Run:  uv run uvicorn app.main:app --reload --port 8000
"""

from __future__ import annotations

import asyncio
import hmac
import logging
from contextlib import asynccontextmanager
from typing import Literal

import httpx
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.requests import Request as StarletteRequest

from . import content, services
from .ask import ChatReply, prefilter, refusal, retrieve
from .llm import service as llm
from .scales import LEVEL_NAMES
from .cache import ProductCache
from .config import get_settings
from .models import Alert, DataMode, Explanation, Forecast, Status, Timeline
from .sources.noaa import PRODUCTS, fetch_product
from .store import CORE, View, demo_view, live_view, sample_view
from .timeutil import iso_z, now_utc

log = logging.getLogger("helio")
settings = get_settings()
_LOOPBACK = {"127.0.0.1", "::1", "localhost"}


def from_frontend(request: StarletteRequest) -> bool:
    """True when the request carries the shared proxy secret (set only by the Next.js server)."""
    secret = settings.proxy_secret
    got = request.headers.get("x-helio-proxy-secret", "")
    return bool(secret) and hmac.compare_digest(got.encode(), secret.encode())


def client_key(request: StarletteRequest) -> str:
    """Rate-limit key, i.e. which visitor this is.

    Deployed: the Next.js server forwards the visitor IP in x-helio-client-ip together with the shared
    secret; we trust it only when the secret matches. Local dev without a secret: the Next dev server
    is on loopback and appends the visitor to X-Forwarded-For, so use the *last* entry (earlier entries
    are visitor-supplied). Anything else is keyed by the direct peer address.
    """
    if from_frontend(request):
        ip = request.headers.get("x-helio-client-ip", "").strip()
        if ip:
            return ip
    peer = get_remote_address(request)
    xff = request.headers.get("x-forwarded-for")
    if peer in _LOOPBACK and xff:
        return xff.split(",")[-1].strip() or peer
    return peer


def require_frontend(request: StarletteRequest) -> None:
    """With HELIO_PROXY_SECRET set, AI endpoints only serve requests relayed by the frontend server."""
    if settings.proxy_secret and not from_frontend(request):
        raise HTTPException(403, "AI endpoints are only available through the Helio website.")


limiter = Limiter(key_func=client_key)


class AppState:
    client: httpx.AsyncClient | None = None
    cache: ProductCache | None = None
    task: asyncio.Task | None = None


state = AppState()


async def _fetch(key: str) -> bytes:
    if settings.offline or state.client is None:
        raise RuntimeError("offline mode")
    return await fetch_product(state.client, key)


@asynccontextmanager
async def lifespan(_: FastAPI):
    state.client = httpx.AsyncClient(timeout=settings.fetch_timeout_s, follow_redirects=True,
                                     headers={"User-Agent": "Helio-edu-dashboard/0.1"})
    state.cache = ProductCache(_fetch)
    if not settings.offline:
        state.task = asyncio.create_task(state.cache.run_forever(min(settings.refresh_seconds, 300)))
    yield
    if state.task:
        state.task.cancel()
    await state.client.aclose()


app = FastAPI(title="Helio. API", version="0.1.0", lifespan=lifespan)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(
    CORSMiddleware, allow_origins=settings.cors_list, allow_methods=["GET", "POST"], allow_headers=["Content-Type"]
)

ModeParam = Query(None, description="live | sample | demo")


async def get_view(mode: DataMode | None) -> View:
    mode = mode or settings.default_data_mode  # type: ignore[assignment]
    if mode == "demo":
        return demo_view()
    if mode == "sample":
        return sample_view()
    assert state.cache is not None
    if not settings.offline:
        await state.cache.ensure(CORE + ["wind_rtsw", "mag_rtsw", "xrays_6h"], timeout=settings.fetch_timeout_s)
    return live_view(state.cache)


@app.get("/api/health")
async def health() -> dict:
    cache = state.cache
    products = {k: cache.freshness(k).model_dump() for k in PRODUCTS} if cache else {}
    return {
        "ok": True,
        "time": iso_z(now_utc()),
        "default_data_mode": settings.default_data_mode,
        "offline": settings.offline,
        "llm_enabled": settings.llm_enabled,
        "core_live": all(products.get(k, {}).get("fetched_at") for k in CORE),
        "products": products,
    }


@app.get("/api/status", response_model=Status)
async def status(mode: DataMode | None = ModeParam) -> Status:
    return services.build_status(await get_view(mode))


@app.get("/api/alerts", response_model=list[Alert])
async def alerts(mode: DataMode | None = ModeParam, limit: int = Query(50, ge=1, le=200)) -> list[Alert]:
    return services.build_alerts(await get_view(mode), limit)


@app.get("/api/timeline", response_model=Timeline)
async def timeline(window: Literal["6h", "24h", "3d", "7d"] = "24h", mode: DataMode | None = ModeParam) -> Timeline:
    return services.build_timeline(await get_view(mode), window)


@app.get("/api/forecast", response_model=Forecast)
async def forecast(mode: DataMode | None = ModeParam) -> Forecast:
    try:
        return services.build_forecast(await get_view(mode))
    except ValueError as exc:
        raise HTTPException(503, str(exc)) from exc


@app.get("/api/impacts")
async def impacts(mode: DataMode | None = ModeParam) -> dict:
    st = services.build_status(await get_view(mode))
    return content.impact_matrix(services.current_levels(st))


@app.get("/api/glossary")
async def glossary() -> dict:
    return {"provenance": "explanation_rule", "terms": content.glossary()}


@app.get("/api/quiz")
async def quiz(n: int = Query(5, ge=1, le=15), seed: int | None = None) -> dict:
    return {"provenance": "explanation_rule", "questions": content.quiz(n, seed)}


class ExplainRequest(BaseModel):
    alert_id: str | None = None
    scale: Literal["R", "S", "G"] | None = None
    level: int | None = Field(None, ge=0, le=5)
    audience: Literal["general", "child", "student", "ham"] = "general"
    lang: Literal["en", "hi"] = "en"
    mode: DataMode | None = None


@app.get("/api/explain", response_model=Explanation)
async def explain_rule_only(
    alert_id: str | None = None,
    scale: Literal["R", "S", "G"] | None = None,
    level: int | None = Query(None, ge=0, le=5),
    mode: DataMode | None = ModeParam,
) -> Explanation:
    """Reviewed rule text for the default view. Never calls a model, so it isn't rate-limited."""
    view = await get_view(mode)
    tgt = services.resolve_target(view, alert_id, scale, level)
    rule = services.explain_rule(tgt.alert, tgt.scale, tgt.level, "general", "en")
    if tgt.alert is None:
        rule.alert_id = None
    return rule


@app.post("/api/explain", response_model=Explanation)
@limiter.limit(settings.rate_limit_ai)
async def explain(request: Request, body: ExplainRequest) -> Explanation:
    require_frontend(request)
    view = await get_view(body.mode)
    tgt = services.resolve_target(view, body.alert_id, body.scale, body.level)
    rule = services.explain_rule(tgt.alert, tgt.scale, tgt.level, body.audience, body.lang)
    if tgt.alert is None and tgt.scale is not None:
        rule.alert_id = None
    return await llm.explain_ai(
        rule,
        target_id=tgt.id,
        event_type=tgt.event_type,
        level_name=LEVEL_NAMES.get(tgt.level or 0, "None"),
        issue_time=tgt.issue_time,
        source="NOAA SWPC",
        audience=body.audience,
        lang=body.lang,
        enabled=settings.llm_enabled,
    )


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=300)
    lang: Literal["en", "hi"] = "en"
    mode: DataMode | None = None


@app.post("/api/chat", response_model=ChatReply)
@limiter.limit(settings.rate_limit_ai)
async def chat(request: Request, body: ChatRequest) -> ChatReply:
    require_frontend(request)
    intent = prefilter(body.question)
    if intent:
        return refusal(intent)  # fixed text, no model call
    status = services.build_status(await get_view(body.mode))
    items = retrieve(body.question, status)
    note = None if status.data_mode == "live" else f"({status.mode_label}, not current conditions.)"
    reply = await llm.chat_ai(body.question, items, body.lang, settings.llm_enabled, note)
    if body.lang != "en" and reply.provenance != "explanation_ai":
        translated = await llm.translate_ai(reply.answer, body.lang, settings.llm_enabled)
        if translated:
            reply = reply.model_copy(update={"answer": translated, "provenance": "explanation_ai", "label": llm.AI_LABEL})
    return reply
