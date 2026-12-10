# Helio.

**Live space weather, translated.** A public dashboard for students, teachers, amateur astronomers and curious people.
It shows what NOAA's Space Weather Prediction Center reports right now, NOAA's own R/S/G scale levels, which
technology those levels can touch, and how the Sun shapes Earth's magnetic environment, without the alarm bells.

> Educational tool. Not an official forecast or warning service. For official products see [NOAA SWPC](https://www.swpc.noaa.gov/).

## Run it

You need **uv** (`pip install uv`) and **Node 20+**. Two terminals, one command each:

```bash
# 1. API on :8000  (uv fetches Python 3.12 and dependencies on first run)
cd backend && uv run uvicorn app.main:app --port 8000

# 2. Web app on :3000  (run `npm install` once first)
cd frontend && npm run dev
```

Open <http://localhost:3000>. The intro plays once per browser session; press any key to skip it.

**Data modes** (status chip in the nav, or `?mode=`):

| Mode | What you see |
|---|---|
| `live` (default) | NOAA SWPC feeds, refreshed in the background every 1–5 min. Stale or missing feeds are flagged; if NOAA is unreachable the app says so and shows saved sample data. |
| `sample` | Saved raw NOAA snapshots from `backend/data/samples/`. Works offline. |
| `demo` | Archived data from the **10–11 May 2024 G5 storm** (`backend/data/demo/`), all real, labelled DEMO DATA everywhere. |

**Fully offline:** `HELIO_OFFLINE=true` on the backend never calls NOAA, and the AI layer is off by default. Everything works.

### Optional: the AI layer

Off unless you turn it on. With it off, every explanation is the reviewed rule text.
The active provider is **Groq, running OpenAI's open-weight `openai/gpt-oss-120b`**; Gemini is kept in the config as a one-block switch.

```bash
cp backend/.env.example backend/.env      # then set HELIO_LLM_ENABLED=true and GROQ_API_KEY=...
```

To **swap provider**, edit `backend/app/llm/llm_config.yaml` (`provider`, `model`, `api_key_env`) and install that
provider's package, e.g. `cd backend && uv add langchain-anthropic`. Nothing else changes.

### Environment files

Each service has its own environment; there is no shared root `.env`.

| Service | Local dev | Deployed |
|---|---|---|
| backend | `backend/.env` (from `backend/.env.example`) | Render → Environment |
| frontend | `frontend/.env.local` (from `frontend/.env.example`) | Vercel/Render → Environment Variables |

The only value both sides share is `HELIO_PROXY_SECRET`. API keys live on the backend only.

### Tests

```bash
cd backend && uv run pytest                  # 130 tests: thresholds, time parsing, alert parsing, cache, validator, LLM fallbacks, Ask
cd frontend && npx playwright test           # 16 smoke tests (desktop + mobile); starts both servers if needed
```

### Docker (optional)

```bash
docker compose up --build    # API on :8000, web on :3000 (written but not run: Docker was not available while building)
```

## Deploy (frontend on Vercel, backend on Render)

1. **Backend on Render**: New → Blueprint → this repo (uses `render.yaml`: root `backend/`, `uv sync`, health check
   `/api/health`). In the dashboard set `GROQ_API_KEY`, `HELIO_PROXY_SECRET` (a long random string) and
   `HELIO_CORS_ORIGINS` (your frontend URL).
2. **Frontend on Vercel**: import the repo with root directory `frontend/`. Set `HELIO_API_BASE=https://<api>.onrender.com`
   and the same `HELIO_PROXY_SECRET`. `HELIO_API_BASE` must be present **at build time**: the `/api` rewrite is compiled
   into the build, so redeploy after changing it.
3. **Check after deploy:**
   - `curl -X POST https://<api>.onrender.com/api/chat -H 'Content-Type: application/json' -d '{"question":"What is Bz?"}'`
     should return **403**, because direct calls can't spend your Groq quota.
   - The same question in the site's Ask drawer should answer.

How the two talk: the browser only ever calls the frontend's own `/api/*`. `src/proxy.ts` adds the visitor's IP and the
shared secret, and the rewrite forwards to Render. The backend trusts that IP only when the secret matches, which gives
real per-visitor rate limits. Render's free plan sleeps when idle: the first visit after a nap can take ~30–60 s for the
API, and the page shows "Connecting" until data arrives.

## Architecture

```
NOAA SWPC JSON/text ──► backend (FastAPI)                                   ──► frontend (Next.js)
                        fetch (httpx, per-product TTL, last-good on failure)      /api/* rewritten to the API (same origin)
                        normalize (UTC parsing, units, defensive parsers)          SSR first status ('use cache', 60 s)
                        tag provenance (observed / official_forecast / derived)    client polling every 60 s
                        content (impacts, glossary, quiz YAML)                    hero canvas, SVG charts, scroll story
                        AI layer (LangChain, optional, validated, cached)          Ask drawer, classroom, notifications
```

- **backend/app/sources/noaa.py**: product registry. Every path was verified with real requests; see DECISIONS.md.
- **backend/app/normalize.py, alerts.py**: parsers that skip bad rows instead of failing. Alert text is parsed only for code, serial, issue time, headline and the `NOAA Scale:` line; `raw_text` is kept verbatim.
- **backend/app/scales.py**: NOAA thresholds, used only for *derived* values (flare class, Kp colouring). Official levels always come from NOAA.
- **backend/app/cache.py, store.py**: TTL cache with staleness flags; live/sample/demo views share one pipeline.
- **backend/app/services.py**: builds each card in isolation, so one broken product degrades one card.
- **backend/app/llm/**: `factory.py` (provider registry, lazy imports), `prompts/*.md` (+ `PROMPT_VERSION`), `chains.py` (LCEL, structured output or JSON with one retry), `validator.py`, `cache.py`, `service.py`.
- **backend/app/ask.py**: deterministic pre-filter and retrieval for Ask; runs before and without any model.
- **frontend/src/components**: `Intro` (ignition), `hero/MagnetosphereCanvas` (live canvas), `sections/*`, `timeline/*` (bespoke d3-scale SVG charts), `learn/*` (scroll-scrubbed SVG), `glossary/*`, `classroom/*`, `ask/*`, `notify/*`.
- **frontend/src/config/brand.ts**: brand name, tagline and hero copy in one place.

### API

| Endpoint | Purpose |
|---|---|
| `GET /api/status?mode=` | Latest alert, official scales (current, past 24 h, predicted), key readings, freshness, data mode |
| `GET /api/alerts` | Parsed alerts with raw NOAA text |
| `GET /api/timeline?window=6h\|24h\|3d\|7d` | X-ray, Kp, wind speed/density, Bz series, events, previous-window overlay |
| `GET /api/forecast` | NOAA 3-day forecast text |
| `GET /api/impacts` | Systems × scales impact matrix for the current levels |
| `GET /api/explain` | Reviewed explanation (no model, not rate-limited) |
| `POST /api/explain` | Audience/language version (AI if enabled, validated; otherwise rule text) |
| `POST /api/chat` | Ask: refusal, answer from glossary/snapshot, or "not found" |
| `GET /api/glossary`, `GET /api/quiz` | Hand-written content |
| `GET /api/health` | Per-product freshness |

## Accuracy and safety rules, and where they live

1. **Official levels are never recomputed.** Taken from `noaa-scales.json` or the alert's `NOAA Scale:` line (`services.build_scales`, `alerts.parse_alert`).
2. **Hedged language only.** Impact text is hand-written with "may/can"; a test fails if any impact says "will", "definitely" or "outage". AI output passes the banned-phrase validator.
3. **Provenance on every item**, shown with a glyph + word badge; the legend is in the footer.
4. **UTC is the source of truth**; local time is shown beside it, never instead.
5. **Stale, down, sample and demo states are said out loud** (status chip, banner, captions, notification prefix).
6. **Quiet is first-class**: level 0 is aurora-green "None · quiet", not an empty or alarming state.
7. **Persistent disclaimer** in the footer of every page.

Before a demo, work through **[REVIEW.md](REVIEW.md)** (every safety-relevant string, generated from the content files).

## Sources

- NOAA SWPC real-time products: <https://services.swpc.noaa.gov/>
- NOAA space weather scales: <https://www.swpc.noaa.gov/noaa-scales-explanation>
- Demo archive: NOAA NCEI (GOES-16 XRS, SWPC daily indices, event reports, 3-day forecast), the Internet Archive (SWPC `alerts.json` and `noaa-scales.json` snapshots of 11 May 2024) and NASA/GSFC OMNI 1-minute solar wind. Details in `backend/data/demo/manifest.json`.

## Status and known limits

- **Lighthouse** (production build): desktop home 100/100/100/100; mobile home performance 81–88 (simulated slow-4G, observed LCP ≈ 0.4 s, CLS 0) with accessibility, best practices and SEO at 100; classroom (mobile) 97/100/100/100. DECISIONS.md lists what was done and what is left.
- The **AI path** is tested with a fake chat model, and was run live on Groq `openai/gpt-oss-120b` for explain (child, ham, Hindi) and chat: 0.6–2.6 s, all passing the validator. Gemini has not been called live (no credits).
- The **Hindi** banned-phrase list and any Hindi AI output need a fluent reviewer. Without AI, Hindi falls back to reviewed English text and says so.
- Live solar wind for the 3-day and 7-day windows comes from NOAA's propagated solar wind product; the older `/products/solar-wind/*` paths are retired.

See **DECISIONS.md** for every design and engineering decision, phase by phase.
