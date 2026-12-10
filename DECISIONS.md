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

## Phase 1 — backend core

- **Provenance of NOAA scale levels.** Current and past-24 h levels from `noaa-scales.json` are tagged `observed` (NOAA's own statement of current conditions). Predicted days are `official_forecast`. Watches and warnings are `official_forecast`; alerts and summaries are `observed`.
- **Levels are never recomputed.** Alert levels come from the message's `NOAA Scale:` line (or `Category Gn` in a watch headline). A K-index alert with no scale line (e.g. K04) gets no level. If `noaa-scales.json` is broken, the scale tiles quote the most recent NOAA alert of each scale instead, labelled with that message as the source.
- **Kp → G (derived, chart colour only).** NOAA's own forecast tables label 4.67 (5-) as G1 and 8.67 (9-) as G5, so Kp is quantised to thirds and a value within one third of the next integer counts. Tests use the exact pairs from the archived 2024-05-11 forecast.
- **Flare class (derived)** truncates rather than rounds, so 9.96e-6 is C9.9 and never jumps to "C10.0" or M1.0.
- **Live failure handling.** Each product has its own TTL (60 s–30 min) and keeps its last good payload on failure. A product is stale after max(3×TTL, 10 min). If a core product (alerts, scales, Kp) has *never* loaded, the whole response switches to the saved sample and says so (`feed_down: true`, mode label "Sample data") rather than mixing sources.
- **First request** waits (≤15 s) only for the light core products; the 4.5 MB X-ray week loads in the background and the chart fills in once it arrives.
- **Card isolation.** `services._guard` wraps each card; a failure appears in `errors[]` and only that card degrades (tested by corrupting two products).
- **Downsampling.** Chart series are bucketed to ≤480 points: max for X-ray (keeps flare peaks), min for Bz (keeps southward dips), mean for wind.
- **Impact matrix** is systems × scales for the current R/S/G levels. Cells where a scale doesn't typically touch a system are null ("not typically affected by this scale"), so quiet conditions read as quiet.
- **Wind in demo mode** is labelled "NASA OMNI solar wind (archived)" as its source.

## Phase 2 — shell, design system, intro, hero

- **Next.js 16.5 with Cache Components.** The initial `/api/status` is fetched in a `'use cache'` function with `cacheLife('minutes')`, so `/` is prerendered and revalidates every minute; the client polls every 60 s while the tab is visible.
- **Same-origin API.** `next.config.ts` rewrites `/api/*` to FastAPI (`HELIO_API_BASE`, server-only). The browser never sees the backend URL or any key.
- **Type:** Instrument Sans (400/500) for display and body, JetBrains Mono for every number, time and code. Display tracking −0.045em, line-height 0.9, fluid sizes. The headline is sized so each of its two lines fits on one line from 390 px up.
- **Palette** exactly as briefed. Light theme darkens the accents (solar `#B83A0B`, aurora `#0A7255`, muted `#4F5868`) to keep AA on paper. NOAA severity has its own ramp (straw → amber → vermilion → crimson → magenta), separate from the brand solar colour and always printed with its level label.
- **Provenance badges** use a glyph *and* a word (filled circle = observed, ringed dot = NOAA forecast, diamond = derived, square = plain language, asterisk = AI), so colour is never the only cue. The legend lives in the footer.
- **CSS layers.** Custom rules sit in `@layer base`/`@layer components` so Tailwind utilities win. An unlayered `* { border-radius: 0 }` had been turning every round dot square.
- **Intro gating without hiding SSR content.** An inline head script adds `html.intro-pending` only if JS runs, the intro hasn't played this session and motion is allowed, with a 7 s safety timeout. With JS off, nothing is ever hidden. The hero's entrance animation runs only after the intro, so returning visitors see no flash.
- **Intro reveal** is a CSS mask (`radial-gradient` with an animated radius) centred on the measured period position, plus a 1 px solar ring that tracks the edge. Measurement waits for `document.fonts.ready`.
- **Magnetosphere canvas.** Shue-style magnetopause and bow shock, with the standoff from solar wind dynamic pressure (`∝ (n v²)^-1/6`) nudged by Kp. Dipole L-shells use a smooth-min squeeze on the dayside and are stretched on the night side; open polar lines feed the tail. Particles slide along the magnetopause and slow in the magnetosheath. Live values ease toward their targets (no jumps). DPR is capped at 1.75; the loop pauses offscreen and when the tab is hidden; reduced motion draws one settled static frame. On-canvas labels (bow shock, magnetopause, aurora, Earth, Sun) make it read as a figure, not decoration.
- **Hero ledger.** A single quiet line under the CTA shows NOAA's current R/S/G levels; in quiet conditions it reads "R0 Radio · none" in aurora green rather than looking alarming.
- **Mode switching** lives in the status chip: it's a button that opens a Live / Sample / Demo radio menu. Mode and theme are `useSyncExternalStore` stores (URL `?mode=` > saved choice > live).

## Phase 3 — live, impacts, timeline

- **Severity ramp re-stepped after validation.** The first ramp failed the dataviz validator (adjacent steps indistinguishable in light mode). Severity is ordinal, so it's now one warm hue family with monotonic OKLCH lightness, ≥0.06 between steps and ≥3.4:1 at the light end, validated with `--ordinal` against both surfaces. Level 0 (quiet) uses aurora green, per the brief. The level name is always printed beside the dot.
- **One axis per chart.** X-ray, Kp, wind speed and Bz are separate stacked charts on a shared UTC x-scale with one crosshair. There is no dual-axis chart.
  - X-ray is log-scale with A/B/C/M/X bands; the floor tracks the data.
  - Kp uses 3-hour bars coloured by the derived G range, with a dashed Kp 5 "G1" line.
  - Bz is drawn around zero, with south shaded.
- **Bz chart added** beyond the brief's three charts, because the Learn story and the canvas both rely on Bz direction.
- **Hover layer:** pointer, tap and keyboard (←/→, Home, End, Esc) move a shared crosshair; each chart shows exact UTC time, value and source. Every chart has an `aria-label` summary (peak, latest), and "View as table" swaps all charts for tables.
- **Compare overlay** draws the previous window dashed and muted, with a legend. NOAA's 7-day products can't supply a previous 7 days, so that case says so instead of drawing nothing.
- **Events list** merges NOAA alerts/watches/warnings with M/X-class flare peaks. Each item has a level chip, a provenance badge and UTC + local time.
- **Impacts** use a real `<table>` on desktop (systems × R/S/G) and stacked per-system blocks on mobile. Empty cells say "Not typically affected by this scale."
- **Local time** shows the date only when it differs from the UTC date, to keep stamps on one line.
- **Timeline is `next/dynamic` (ssr:false)**, as is the canvas. Live and Impacts render in the server HTML.

## Phase 4 — learn story and glossary

- **Learn is one SVG scene**, pinned and scroll-scrubbed through five steps (flare light, wind/CME transit, magnetospheric shielding, Bz-south coupling with aurora, affected systems), one sentence each. Variable physics says "typically" (CME transit, L1 lead time).
- **Progressive enhancement:** the server HTML is an ordered list of all five steps beside the finished diagram. JS arms the stage (`data-armed`) and only then hides steps for the pinned crossfade. With reduced motion it is never armed.
- **The pin targets the stage, not the section**, so the heading scrolls away normally. A body ResizeObserver calls `ScrollTrigger.refresh()` when the page height changes (the lazy timeline and late data shifted positions on mobile).
- **Phones** get a slightly cropped viewBox, larger SVG text, and no SVG system labels. Step 5's sentence already names every system, so nothing is lost.
- **Glossary** comes from `/api/glossary`, fetched on the server with `'use cache'` + `cacheLife('hours')` and shared through context. `<Term>` is a real link to the entry (`#g-id`) with a hover/focus tooltip (`role="tooltip"`, `aria-describedby`, Esc closes). The section has live-filtered search with a polite result count.

## Phase 5 — LangChain layer, explain, Ask

- **Factory.** `app/llm/factory.py` maps a provider name to a small builder that imports its package lazily (`google_genai` default, plus `anthropic`, `openai` and `ollama`). Swapping provider means editing `llm_config.yaml` and installing the provider package. Missing key, missing package or an unknown provider raises `LLMUnavailable`, which every caller treats as "use rule text". A test asserts that no module outside `app/llm` mentions a provider package.
- **Default model** is `gemini-2.5-flash`. Check it's still a current model name before demoing with a key. The AI layer is **off by default** (`HELIO_LLM_ENABLED=false`), and the app is fully functional offline without it.
- **Chains** are LCEL (`prompt | model | parser`). They try `with_structured_output(pydantic)` first, and if the provider can't do that, parse JSON with one corrective retry. Each call has a hard timeout of `timeout_s + 2`.
- **The default view never calls a model.** "Everyone + English" is always the reviewed rule text. AI only runs for other audiences or Hindi, and its output is shown under "AI-simplified explanation, not an official forecast".
- **Validator** (every output, explain and chat):
  - Banned phrases per language. English uses word starts; Hindi uses Devanagari-aware boundaries, so कल doesn't match inside विकल्प.
  - Level codes must equal the input; times must equal the input (HH:MM or HHMM UTC).
  - No Devanagari digits, no level codes spelled in Devanagari.
  - Impact IDs exactly as supplied; length caps.
  - Any failure discards the output silently.
- **Explanation target:** an explicit alert, else the latest scaled NOAA alert if it is the newest message or under 24 h old, else NOAA's highest current level. A week-old alert is never explained as if current.
- **Cache key** = target id + audience + lang + `PROMPT_VERSION` + provider:model. It's an LRU (256) persisted atomically to `backend/.cache/llm_cache.json` and never refreshed by polling.
- **Ask.** A deterministic pre-filter runs first; forecast, personal-risk, health and off-topic questions get the fixed refusal and a NOAA 3-day forecast link, with no model call. Retrieval pulls ≤4 items from the glossary and the current snapshot. Without AI the answer is those items verbatim, with their sources named. With AI the model may only reword; its cited source ids must be a subset of the supplied items, otherwise the verbatim answer is used. Hindi chat answers use the `translate` task, validated the same way.
- **Hindi without AI** falls back to the reviewed English text with a one-line note. Hand-written Hindi impact text would need a fluent reviewer; the Hindi banned-phrase list is in REVIEW.md for the same reason.
- `/api/explain` and `/api/chat` are rate-limited (`HELIO_RATE_LIMIT_AI`, default 10/min per IP). LangSmith tracing is forced off unless explicitly enabled.
- **Not exercised here:** a real Gemini call (no key in this environment). The AI path is proven with LangChain's `GenericFakeChatModel` through the same factory registry: success, cache hit, JSON retry, validator rejection, timeout and provider error.

## Phase 6 — classroom, quiz, notifications

- **Shared `Shell`** (server component) holds the cached status and glossary fetches, providers, nav, footer, Ask and the notifier, so `/classroom` behaves exactly like `/`. The intro only plays on `/`.
- **Bz now drawn on the canvas.** With southward Bz there is a reconnection mark at the magnetopause nose and aurora-coloured energy paths to both poles, scaled by how far south Bz points. It also appears in the hero during live southward-Bz periods.
- **Classroom diagram** reuses the hero canvas with two sliders (speed 250–950 km/s, Bz −50…+50 nT) and four presets, including "Like 10–11 May 2024" (≈750 km/s, Bz −45 nT, from the demo archive). Sliders feed the canvas a qualitative activity knob for aurora size; it is never shown as a Kp number. The read-out is hand-written conditional text, and the frame carries a permanent "Illustration, not a forecast" tag.
- **Quiz:** 5 random questions from the 15-question bank. Answers and explanations come only from the bank, with glossary links per question; focus moves to each new question; the score screen offers a new set. No LLM rewording of stems (stretch item skipped: little value, more risk).
- **Notifications:**
  - Minimum R/S/G levels are stored in `localStorage` ("Off" by default).
  - While the tab is open, a toast (and optionally a browser notification, after permission) fires when NOAA's current level reaches the minimum and is higher than the last one announced this session (per data mode).
  - Wording is fixed and neutral: "NOAA reports G2 (Moderate) geomagnetic storm conditions." Outside live mode it is prefixed with the mode label, so demo data never looks live.

## Phase 7 — hardening

- **Playwright smoke suite** (`frontend/e2e`, desktop + mobile): intro skip by key and click and once-per-session; theme toggle persistence; mode toggle to clearly labelled demo data; chart window switch and table view; Ask refusing "will my GPS fail tomorrow?"; reduced-motion path (no intro, all five Learn steps visible); footer disclaimer and provenance legend. The config starts the API with `HELIO_OFFLINE=true`, so tests never depend on NOAA.
- **Bugs the tests found:** the status chip rendered twice (desktop and compact copies), so it is now one responsive element. A key pressed before hydration couldn't skip the intro; the cover now marks itself ready, and the intro still ends on its own regardless.
- **Accessibility to 100:**
  - `--faint` raised to ≥4.5:1 on every surface in both themes.
  - Tap targets padded to ≥24 px.
  - The hero is no longer faded in under the intro. As in the brief, the reveal uncovers an already-laid-out hero, so text is never hidden or mid-fade.
- **Performance, what was done:**
  - GSAP and Lenis load on demand (`loadGsap()`); scroll-triggered animations initialise when the browser is idle.
  - The hero canvas holds its loop until the reveal.
  - Below-the-fold sections hydrate in their own Suspense boundaries.
  - `content-visibility: auto` on the glossary and footer. Not on Impacts: there it made axe sample the wrong background and report a false contrast failure.
  - The intro's reveal ring is an SVG circle (its radius attribute changes), not a moved/resized div, which had caused CLS 0.39.
- **Performance, results (production build):** desktop home 100; classroom (mobile) 97; mobile home 81–88 across runs (simulated slow 4G with 4× CPU: LCP 3.4–3.9 s simulated vs ≈0.4 s observed, CLS 0, TBT ≈150–330 ms). The remaining gap is hydration of a long single page plus the intro. Next levers, not done: convert static sections to server components, and replace GSAP in the intro with the Web Animations API so the first visit loads no animation library.
- **Rate limiting fixed for the proxy.** Behind the Next rewrite every request arrives from loopback, so all visitors shared one bucket (Lighthouse hit 429s). The key is now the address the proxy appended (the *last* `X-Forwarded-For` entry), and only when the direct peer is loopback; visitor-supplied entries are ignored. The default explanation moved to `GET /api/explain` (rule text, never a model, not limited).
- **Real bug:** pydantic-settings doesn't export `.env` to `os.environ`, so a `GOOGLE_API_KEY` in `.env` was invisible to the provider SDK. `config.py` now loads `.env` into the environment (existing variables win).
- **Copy fix:** the demo banner said "archived NOAA measurements", but the demo solar wind is NASA OMNI. It now says "NOAA (and NASA solar wind)".
- **REVIEW.md is generated** by `backend/scripts/make_review.py` from the same YAML the API serves, plus the fixed UI and code strings: 182 checklist items.
- **Docker:** Dockerfiles and `docker-compose.yml` are provided but were not run (Docker isn't installed in this environment).

## After phase 7 — Groq provider and deployment

- **Groq is the active LLM provider** (`provider: groq`, `openai/gpt-oss-120b`, key `GROQ_API_KEY`), because there are no Gemini credits. Gemini stays in `factory.py` and as a commented block in `llm_config.yaml`. Adding it took one builder function in `factory.py`, a config edit and `langchain-groq`, which shows the abstraction holds.
- **gpt-oss is a reasoning model.** Groq counts hidden reasoning tokens inside `max_tokens`, so the budget is 2000 (explain) and 1200 (chat/translate), with `reasoning_effort: low` for latency. Structured output uses `method: json_schema` (`structured_method` in config). If a provider's structured mode errors for any reason other than a timeout, the chain now falls through to plain JSON parsing with one retry instead of giving up.
- **Live check** (demo data, 2026-12-10): explain for child/en, ham/en, student/hi, plus two chat questions; 0.6–2.6 s each, all passed the validator. Two findings:
  - Chat answers about "current" levels in demo mode dropped the context's "not current conditions" caveat, so the backend now restates it in code whenever a snapshot item was used.
  - The Hindi summary added an unsupported phrase ("moderate to strong magnetic activity") that no lexical validator can catch, which is why Hindi needs the fluent review in REVIEW.md.
- **No shared root `.env`.** On Render and Vercel each service has its own environment, so the backend now loads only `backend/.env` (local dev) and the frontend uses `frontend/.env.local`. Each has its own `.env.example`. Keys live only on the backend.
- **Proxy secret for deployment.** Once deployed, requests reach the backend from Vercel/Render infrastructure, not loopback, so per-visitor rate limits would collapse into one bucket, and anyone could call the Render URL directly and spend the Groq quota.
  - `frontend/src/proxy.ts` (Next 16's renamed middleware) adds `x-helio-client-ip` and `x-helio-proxy-secret` to `/api/*` requests before the rewrite.
  - The backend trusts the forwarded IP only on a constant-time secret match.
  - With `HELIO_PROXY_SECRET` set, `POST /api/explain` and `/api/chat` return 403 unless the request came through the site. GET endpoints (NOAA data, rule text) stay public.
- `render.yaml` is a blueprint for the API: `uv sync --frozen`, `$PORT`, health check, secrets as `sync: false`. Header propagation through the deployed rewrite has not been observed yet; the README gives a two-step post-deploy check.

## Submission size

- The challenge requires a repository under 10 MB; the first version was 16.2 MB of files, mostly raw NOAA JSON.
- **Raw snapshots are now stored gzipped** (`data/samples/*.gz`, `data/demo/*.gz`). `app/snapshots.py` writes them deterministically (`mtime=0`) and reads `.gz` transparently. Decompressed bytes are identical to what NOAA or the archive served, checked when converting. 12.65 MB became 1.62 MB.
- **Phase screenshots are WebP** (2.49 MB became 0.81 MB). LinkedIn post images are git-ignored.
- **Tests pin their own settings** in `conftest.py`, so a developer's `backend/.env` (e.g. a proxy secret) can't change results.
- **History was rewritten once** (with the owner's approval, using `git filter-repo`) to drop the old uncompressed blobs from past commits. All 15 commits and their messages are kept, and the final tree is byte-identical. Fresh clone: 10.4 MB became 6.5 MB. Side effect: commits before the gzip change no longer contain sample/demo data files, so sample and demo modes only work from that commit on.
