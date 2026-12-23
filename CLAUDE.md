# CLAUDE.md — GovBot

This file is the **single source of truth** for the GovBot project. Every change must stay
consistent with this spec. If the implementation deviates, update this file to match.

---

## 1. Project goal

**GovBot** is a multilingual, AI-powered web application that gives citizens, foreign
residents, and tourists in Uzbekistan plain-language answers to government-related
questions (public services, legal procedures, administrative requirements, regulations)
through natural conversation — without forcing them to navigate multiple official sites.

**Tagline:** _"Government Information Made Simple Through AI."_

Two ways users get answers:

1. **AI chat** — a conversational assistant powered by an LLM (OpenAI API) that answers
   free-form questions in natural language.
2. **Scenario Catalog** — curated, predefined answers for frequently requested topics
   (passport renewal, business registration, taxation, healthcare services, visa
   requirements, vehicle/transport rules, residence registration, etc.).

**Languages:** Uzbek (Latin) `uz`, Russian `ru`, English `en`. The entire product — UI,
AI responses, and scenario content — works in all three. The AI answers in the language
the user writes in (or the language they selected). Default UI language: `uz`.

---

## 2. Technology stack (exact)

### Frontend
- React 18 + Vite
- React Router (routing)
- React Context + hooks for state (no Redux)
- `react-i18next` for UI strings (uz / ru / en)
- Plain modern CSS / CSS modules — clean, accessible, responsive, mobile-first
- `axios` for API calls, with a JWT interceptor (attach access token, refresh on 401)
- Email + password forms → app-issued JWT

### Backend
- Python 3.12, Django 5.x, Django REST Framework
- PostgreSQL 16 via Django ORM (`psycopg`)
- Auth: **email + password** sign-in/registration → app-issued **JWT**
  (`djangorestframework-simplejwt`). Passwords hashed with Django's PBKDF2; validated with
  Django's password validators. Email is the username field.
- OpenAI integration via the official `openai` Python SDK
- `django-cors-headers` for the Vite dev origin + production origin
- `django-environ` for config from environment
- `whitenoise` to serve Django admin static files under gunicorn (no nginx in front of
  the backend container)

### Database
- PostgreSQL 16

### Deployment
- Frontend: Vercel project `govbot-web` (Git integration, `main` → production; `/api/*` is proxied
  to Render, see `frontend/vercel.json` and DEPLOY.md).
- Backend: Render web service `govbot-backend` (`render.yaml`, Dockerfile, `entrypoint.sh`:
  migrate + seed + legal-corpus import); database — Supabase Postgres (pgvector optional).
- Android app: GitHub Releases (`app/README.md`). CI: `.github/workflows/ci.yml` runs backend
  pytest, frontend vitest + build, app typecheck + jest.
- Local / self-hosted alternative: Docker Compose (`docker-compose.yml`: `db`, `backend`, `frontend`).

---

## 3. Repository structure

```
govbot/
├── CLAUDE.md · README.md · DEPLOY.md     # spec, overview, deploy runbook
├── Makefile · docker-compose.yml · render.yaml
├── .github/workflows/ci.yml             # tests only (deploys = Vercel/Render integrations)
├── backend/                             # Django 5 + DRF
│   ├── config/                          # settings, urls, wsgi/asgi
│   ├── accounts/  chat/  scenarios/     # auth+JWT · conversations+OpenAI · catalog
│   ├── knowledge/  billing/             # RAG knowledge base (legal corpus) · plans
│   ├── tests/  conftest.py  pytest.ini
│   ├── entrypoint.sh  Dockerfile  requirements.txt
│   └── railway.json                     # alternative host (DEPLOY.md §1b)
├── frontend/                            # React 18 + Vite (Vercel)
│   └── src/ api · auth · chat · components · config · hooks · i18n · native · pages · styles · theme · utils
├── app/                                 # Expo / React Native Android client 2.x (see app/README.md)
│   ├── app/ (expo-router) · src/ · __tests__/ · plugins/ · assets/
└── docs/
    ├── adr/                             # decisions
    ├── research/                        # live research (llm-options-2026-12)
    └── archive/2026/                    # executed plans, audits, reviews, screenshots
```

---

## 4. Backend specification

### 4.1 Data model

**`accounts.User`** (custom user model; `AUTH_USER_MODEL = "accounts.User"`):
- `email` (unique, used as username field), `full_name`, `avatar_url` (optional),
  `preferred_language` (`uz`/`ru`/`en`, default `uz`), `created_at`, plus the hashed
  `password` from `AbstractBaseUser`.
- `USERNAME_FIELD = "email"`, no `username` field.

**`chat.Conversation`**:
- `user` (FK), `title` (auto-generated from first message), `language`, `created_at`,
  `updated_at`.

**`chat.Message`**:
- `conversation` (FK), `role` (`user` / `assistant`), `content` (text), `created_at`,
  optional `tokens` (int, nullable), `model` (char, nullable), `sources` (JSON list,
  nullable — RAG citations `[{slug,title,source_url}]` persisted on a grounded assistant
  reply so reopened conversations still show them).

**`chat.MessageFeedback`** (answer quality signal):
- `message` (OneToOne → assistant Message), `rating` (`up`/`down`), `reason` (text, optional),
  `created_at`, `updated_at`. One row per message; re-rating upserts.

**`scenarios.Category`**:
- `slug` (unique), `icon` (emoji/icon name string), `name` (JSON: `{uz,ru,en}`),
  `description` (JSON: `{uz,ru,en}`), `order` (int).

**`scenarios.Scenario`**:
- `category` (FK), `slug` (unique), `title` (JSON: `{uz,ru,en}`),
  `body` (JSON: `{uz,ru,en}`, markdown-capable), `source_url` (URL, optional — official
  agency link surfaced when the AI cites this scenario), `tags` (JSON list), `order` (int),
  `is_published` (bool, default True), `updated_at`.
  2026-10 additions (migration `0004`, additive): `status` (`draft`/`review`/`published`,
  kept in sync with `is_published` — `set_status()` drives visibility), `verified_at`
  (date, nullable — A3), `checklist` (JSON `{uz,ru,en: [str]}` — C1, editor-filled only),
  `audience` (JSON list of `citizen`/`resident`/`tourist`; empty = everyone — B3).

**`scenarios.ScenarioRevision`** (E2): `scenario` (FK), `data` (JSON snapshot of the
editable fields), `author_email`, `note`, `created_at`. One row is written before every
admin update and before a restore, so restores are undoable.

**`scenarios.ScenarioEmbedding`** (RAG grounding store):
- `scenario` (FK), `language` (`uz`/`ru`/`en`), `vector` (JSON list of floats), `model`,
  `updated_at`; unique per (`scenario`, `language`). Vectors are stored as plain JSON (not
  pgvector) and ranked by brute-force cosine in Python — chosen for KISS at catalog scale
  and to keep the SQLite dev fallback working. Swap in pgvector once the catalog reaches
  thousands of rows.

> Convention: multilingual fields are stored as JSON objects keyed by language code
> (`{"uz": "...", "ru": "...", "en": "..."}`). Serializers resolve a single language via a
> `?lang=` query param, falling back uz → en → ru → first available.

### 4.2 API endpoints (DRF, under `/api/`)

**Auth**
- `POST /api/auth/register/` — body `{ email, password, full_name?, preferred_language? }`.
  Create the account, return `{ access, refresh, user }` (auto sign-in).
  Validation errors keep the `{field: [message]}` shape but are localized uz/ru/en
  (`accounts/messages.py`; language from `preferred_language`, then `Accept-Language`,
  default `uz`). Password: ≥ 8 chars, not only digits, not a common password, not the
  email name. Email is trimmed + lower-cased; `full_name: null` and `preferred_language`
  like `ru-RU` are accepted (normalized). A double submit answers 400, never 500.
- `POST /api/auth/login/` — body `{ email, password }`. Return `{ access, refresh, user }`.
  Throttled per IP (`AUTH_THROTTLE`) and per trimmed lower-cased email
  (`AUTH_EMAIL_THROTTLE`, `accounts/throttles.py`), so rotating `X-Forwarded-For` cannot
  buy unlimited guesses against one account.
  Email match is case-insensitive (`User.objects.get_by_natural_key`); sign-up and sign-in
  update `last_login` (SimpleJWT `UPDATE_LAST_LOGIN`).
- `POST /api/auth/refresh/` — SimpleJWT refresh.
- `GET  /api/auth/me/` — current user profile (auth required).
- `PATCH /api/auth/me/` — update `preferred_language`, `full_name`.

**Chat** (auth required)
- `GET    /api/conversations/` — list current user's conversations (no messages).
- `POST   /api/conversations/` — create a conversation.
- `GET    /api/conversations/{id}/` — conversation with its messages.
- `DELETE /api/conversations/{id}/`.
- `POST   /api/conversations/{id}/messages/` — body `{ content, language }`. Persists the
  user message, calls the OpenAI service, persists and returns the assistant reply. Response
  includes `sources: [{slug,title,source_url}]` (B1) — the RAG grounding citations, empty
  when ungrounded. **Rate limited** per user (A1): a burst (`CHAT_THROTTLE_BURST`, default
  20/min) and a sustained (`CHAT_THROTTLE_SUSTAINED`, default 500/day) throttle; a 429
  returns a localized message. `content` is length-capped server-side by
  `CHAT_MAX_MESSAGE_CHARS` (default 4000) with a localized 400 (S3).
  **Streaming:** implemented via Server-Sent Events at
  `POST /api/conversations/{id}/messages/stream/` (chunked `text/event-stream`); it emits an
  `event: sources` frame before `event: done`. Both endpoints are throttled identically.
  The stream views (and the guest stream) use `chat.negotiation.StreamContentNegotiation`,
  so `Accept: text/event-stream` is accepted and errors stay JSON.
  The non-streaming endpoint above returns the full reply as JSON.
- `POST   /api/messages/{id}/feedback/` — body `{ rating: up|down, reason? }` (A2). Owner-only,
  assistant messages only, idempotent upsert.

**Scenarios** (public read; admin write via Django admin)
- `GET /api/scenarios/categories/?lang=uz`
- `GET /api/scenarios/?category={slug}&lang=ru&search=...`
- `GET /api/scenarios/{slug}/?lang=en`

**Admin — chat oversight** (staff only)
- `GET /api/admin/feedback/?rating=down` — paginated feedback list, newest first, with the
  rated message content + conversation language (A3).
- `GET /api/admin/analytics/questions/?days=30` — top question terms, message/conversation
  counts, and a per-language split over the window (C1).
- `GET /api/admin/analytics/gaps/?days=30` — frequent questions whose reply retrieved no
  grounding, clustered and ranked by frequency = missing scenarios (C2). Paraphrases are
  merged (A8): embedding cosine in vector mode, stemmed-term Jaccard otherwise; each gap
  carries `variants`.

**Upgrades 2026-10** (full checklist: `docs/archive/2026/research/upgrade-plan.md`)
- `POST /api/auth/logout/` `{refresh}` — revokes the refresh token (F2; SimpleJWT
  `token_blacklist`, `BLACKLIST_AFTER_ROTATION=True`). Always 205.
- **Cookie auth (F1):** with the opt-in request header `X-Auth-Cookie: 1`, login/register/
  refresh/logout keep the refresh token in the httpOnly cookie `govbot_refresh` (HttpOnly,
  `Secure` unless `DEBUG`, `SameSite=Lax`, `Path=/api/auth/`) instead of the JSON body;
  refresh/logout read it from the cookie. The frontend keeps the access token in memory
  only, migrates a legacy localStorage token once, and uses Web Locks to serialise refresh
  across tabs. CORS credentials are disabled (same-origin); `x-auth-cookie` is an allowed
  header.
- **Same-origin API:** the frontend always calls `/api` (`VITE_API_BASE_URL=/api`, set in
  Vercel Production). Vercel rewrites `/api/(.*)` → `https://govbot-backend-3utu.onrender.com/api/$1`
  (regex, so trailing-slash URLs match) with rewrite caching OFF
  (`x-vercel-enable-rewrite-caching: 0`, `Cache-Control: no-store`); locally the Vite dev
  proxy does it, in compose nginx does. SSE streams incrementally through the proxy.
- `POST /api/auth/me/delete/` `{password}` — self-delete account + conversations (F3);
  the last active staff account cannot delete itself.
- `GET /api/auth/me/export/` — JSON download of profile, conversations, messages, feedback (F3).
- `GET /api/config/` — public, non-secret flags: `guest_chat`, `chat_mode`, `ai_mode`
  (`live`/`mock`/`catalog_only`/`degraded` — `degraded` while the LLM circuit breaker is
  open), `billing_enabled`. (The Telegram bot and its `telegram_bot` flag were removed
  2026-12-06 by owner decision.)
- `GET /api/health/llm/` — public, secret-free LLM status for monitoring:
  `{llm_ok, last_error, breaker_open}`; `last_error` is only the exception class name
  (e.g. `RateLimitError`), never the message.
- `POST /api/chat/guest/stream/` `{content, language, plain?, history[]}` — stateless guest
  SSE turn (B1). 404 unless `GUEST_CHAT_ENABLED`; IP-throttled (`GUEST_THROTTLE_*`); nothing
  persisted. `/api/chat/related/` is also open to guests only while guest chat is enabled.
- Message endpoints accept `plain: true` (R5 simple language) and return/emit the reply
  `language` (A7 — detected from the question when confident).
- `GET /api/scenarios/?audience=citizen|resident|tourist` — role filter (B3); search folds
  Uzbek apostrophes ʻ ʼ ‘ ’ to `'` (R4).
- Admin: `/api/admin/scenarios/?status=`, `…/{id}/revisions/`, `…/{id}/revisions/{rid}/restore/`
  (E2), `/api/admin/scenarios/stale/` (E4), `/api/admin/kb/sources/` CRUD + `…/{id}/reindex/` (E3).

**Billing (disabled until configured)** — app `billing` (Stage 2 groundwork; production behaviour is unchanged until the owner prices a plan AND sets provider keys).
- Models: `Plan` (`code` free/plus/business, `name` JSON, `price_uzs` NULL = not for sale, `period_days`, `daily_question_limit` NULL = unlimited, `features`), `Subscription`, `Order` (what is being paid; Payme `account.order_id` / Click `merchant_trans_id`), `PaymentTransaction` (unique per provider+txn id; states 1/2/-1/-2 as Payme; no card data). `python manage.py seed_plans` (also run by `entrypoint.sh`) creates the three plans only when missing, unpriced, unlimited; edit them in Django admin.
- `billing.limits.check_question_allowed(user)` runs before the LLM in both authenticated message endpoints: counts `role=user` messages since local midnight (`Asia/Tashkent`) vs `active_plan_for(user).daily_question_limit`; exceeded -> **402** `{code:"plan_limit", detail:<uz/ru/en>, plan, limit}` (SSE: before the stream starts). Staff never limited; guest chat unchanged.
- `GET /api/billing/plans/?lang=` (public), `GET /api/billing/me/` (auth: plan, `used_today`, `limit`, `subscription_end`), `POST /api/billing/checkout/` `{plan, provider, lang?}` (auth; 400 `billing_disabled|provider_unavailable|plan_not_for_sale`; returns the provider checkout URL). `/api/config/` exposes only `billing_enabled` (a plan has a price AND a provider is configured).
- `POST /api/billing/payme/` — Payme Merchant API JSON-RPC (404 unless `PAYME_MERCHANT_KEY`; Basic `Paycom:<key>` or `PAYME_TEST_KEY`; errors are HTTP 200 with -32504/-32700/-32600/-32601/-32300, -31001/-31003/-31007/-31008/-31050/-31099); 12 h timeout. `POST /api/billing/click/prepare/` and `/complete/` — Click SHOP API (404 unless `CLICK_SERVICE_ID`+`CLICK_SECRET_KEY`; md5 `sign_string`; errors 0/-1/-2/-3/-4/-5/-6/-8/-9). Both are idempotent, run under `select_for_update`, and Perform/Complete extend the subscription by `plan.period_days`. Callbacks are exempt from auth/CSRF and use only the per-IP `BILLING_WEBHOOK_THROTTLE` (default 600/min).

### 4.3 OpenAI service (`chat/services.py`)
- `generate_reply(messages, language)` builds the request and calls the OpenAI Chat
  Completions API. A streaming variant `stream_reply(messages, language)` yields chunks.
- Reads `OPENAI_API_KEY`, `OPENAI_MODEL` (default `gpt-4o-mini`), `OPENAI_EMBEDDING_MODEL`
  (default `text-embedding-3-small`), `OPENAI_MAX_TOKENS` (default 1200) and
  `OPENAI_TEMPERATURE` (default 0.3) from env.
- **RAG grounding (`chat/retrieval.py`):** before each reply, the latest user question is
  matched against the Scenario Catalog and the most relevant scenarios are injected into the
  prompt as an "official reference material" block, with a localized instruction to prefer
  that material, cite the `source_url`, and admit uncertainty (pointing to the official
  body) when the material doesn't cover the question. Two modes, chosen automatically:
  **vector** (embed the query, cosine-rank `ScenarioEmbedding` rows) when a key is set;
  **keyword** (term overlap on scenario text) as fallback in mock mode or before embeddings
  are built — so grounding is demonstrable in local dev without a key. Embeddings are
  refreshed on scenario save via a `post_save` signal and can be backfilled with
  `python manage.py embed_scenarios`.
- **System prompt** (`chat/prompts.py`, v2 2026-12: one English instruction set for every
  reply language, written for reasoning models such as `gpt-6-luna`) that:
  - defines GovBot as an assistant for Uzbekistan government / public-service information,
    gives today's date (Tashkent) and names the reply language (`uz` Latin with ʻ, `ru`, `en`),
  - asks for a structured, actionable answer: a direct answer first, then (as applicable)
    who it applies to, documents, numbered steps with where they happen, fees/deadlines only
    from the reference material, where to apply (my.gov.uz, 1242); usually 120–250 words,
  - never invents specific legal article numbers, fees, deadlines, phones or URLs; says who
    can confirm instead, and adds one short "verify here" line when details may be outdated.
  - `python manage.py eval_answers [--effort low,medium] [--lang uz] [--limit N]` prints
    answers to 12 fixed uz/ru/en questions (incl. fee/deadline traps) from the live pipeline,
    nothing stored — run it in the Render Shell to judge prompt/model/effort changes.
- Includes recent conversation history (last N=10 messages) for context.
- Handles API errors gracefully → never a bare error: on any OpenAI failure (quota, auth,
  timeout) the reply falls back to the catalog (`catalog_only_reply`) with a localized
  "AI unavailable" notice; the message is stored with `model="fallback"`, the SSE stream
  emits `event: status {"degraded": true, "reason": "llm_unavailable"}` before `done`, and
  non-stream responses carry `degraded: true`. A circuit breaker (shared cache) skips
  OpenAI for `LLM_COOLDOWN_SECONDS` (default 120, `0` disables) after a provider failure so
  users don't wait on a dead provider; a request-specific rejection (400/409/422, e.g. the
  content filter) degrades only that reply. The SDK client has `OPENAI_TIMEOUT` /
  `OPENAI_MAX_RETRIES`. A stream closed mid-answer still stores the partial reply. The frontend shows degraded replies as notices with a
  Retry button and no 👍/👎 or related-question chips.
- **Mockable:** if `OPENAI_API_KEY` is unset, returns a clear localized canned reply so the
  app runs in development without a key.
- **Trust & safety (2026-10):**
  - A6 — when retrieval finds nothing, an explicit "no verified material" system message
    tells the model to say so and avoid specific fees/deadlines/articles.
  - A5 — the system prompt asks one clarifying question when the answer depends on the
    user's status (citizen / resident / tourist).
  - F5 — `chat/safety.mask_pii` masks passport, PINFL, phone, card and email in the query
    (before embedding) and in the history sent to OpenAI. Stored messages are unchanged.
  - F6 — retrieved catalog/KB/web text is sanitised (`sanitize_reference`) and wrapped in
    one `<reference>` block with a "data, not instructions" guard; red-team cases live in
    `tests/test_safety.py`.
  - E5 — `CHAT_MODE=catalog_only` never calls the LLM; replies list matching scenarios.
- **Retrieval quality (A4):** keyword mode matches 5-letter stems with extra weight for
  title hits. `python manage.py eval_retrieval [--sweep] [--show-misses]` measures
  recall@k on the golden set in `chat/eval_golden.py` (keyword mode: 55% → 86% on 29 cases).
- **Ops commands:** `purge_conversations` (F4, uses `CONVERSATION_RETENTION_DAYS`),
  `check_scenario_links` (E4, exits non-zero on broken source links),
  `apply_content_updates` (runs every deploy; idempotent; writes a `ScenarioRevision` first
  and never overwrites editor changes — sets official `source_url`s and document checklists;
  `verified_at` stays empty until the owner checks), `createcachetable` (entrypoint; backs
  the shared `DatabaseCache` so throttles hold across gunicorn workers and restarts).

### 4.4 Settings
- CORS for `http://localhost:5173` (Vite) and `FRONTEND_ORIGIN` env var (production).
- DRF default auth = JWT; default permission = `IsAuthenticated`, except scenario read
  endpoints which are `AllowAny`.
- DB from `DATABASE_URL` (or discrete `POSTGRES_*` vars) — works locally and in Docker.
  When neither is set, a local SQLite file (`db.sqlite3`) is used so the backend runs
  instantly in development. Tests force this SQLite fallback via `conftest.py`.
- All models registered in Django admin (incl. read-only `MessageFeedback`).
- Seed command `python manage.py seed_scenarios` populates the catalog with realistic,
  clearly-marked sample entries in all three languages. It runs on every deploy, so it only
  creates missing scenarios and fills empty fields — it never overwrites existing ones
  (status, editor edits). `--reset` overwrites them (local dev only).
- **SECRET_KEY guard (S1):** with `DEBUG=False` the app refuses to start on the insecure
  default key (`config.settings.require_secure_secret_key`, skipped only under pytest).
- **Chat throttles (A1):** `DEFAULT_THROTTLE_RATES` scopes `chat_burst` / `chat_sustained`,
  read from `CHAT_THROTTLE_BURST` / `CHAT_THROTTLE_SUSTAINED`; applied on the message +
  stream views only.
- **Tunables:** `CHAT_MAX_MESSAGE_CHARS` (S3), `RETRIEVAL_TOP_K` / `RETRIEVAL_MIN_SCORE`
  (B4) are all env-configurable.

---

## 5. Frontend specification

### 5.1 Pages & routing
- `/` **Landing** — value prop, tagline, language switcher, CTA into chat, preview of
  scenario categories.
- `/login` — email + password sign-in form. On success → store JWT, redirect. Links to
  `/register`.
- `/register` — full name + email + password form. Creates the account and auto-signs in.
- `/chat` (protected) — sidebar (conversation list + "new chat"), message area with
  user/assistant bubbles, input box, language indicator, loading/typing state, streaming
  assistant response.
- `/scenarios` — Scenario Catalog: category grid, search box, language-aware.
- `/scenarios/:slug` — scenario detail rendered from markdown, with an "Ask the AI about
  this" button that opens chat pre-filled.

### 5.2 Auth & i18n
- Auth context: `user`, `login`, `logout`, token handling. Axios interceptor attaches the
  access token and refreshes on 401.
- `react-i18next` with `uz.json`, `ru.json`, `en.json` for all UI strings.
- Persistent `LanguageSwitcher` — choice persisted to localStorage and to the user profile
  when logged in. Default `uz`.
- Selected UI language is sent as the `language` field to chat/scenario endpoints.

### 5.3 UX/design
- Clean, modern, trustworthy "civic" feel — friendly, not bureaucratic. Responsive
  (mobile-first), accessible (labels, focus states, keyboard nav). Light "Samarqand × Paxta"
  theme only (direction D: `styles/civic.css` + `civic-pages.css`, imported last; #F5F6F8 page,
  white 28px cards, turquoise #0A6E78 accent, gold decor-only ornament, glass header, pill
  buttons, `color-scheme: light`; every token pair AA). No hover tooltips (`title=`) or hint microcopy.

### 5.4 Post-MVP features
- **Sources chips (B2):** grounded assistant answers render clickable source chips linking to
  `/scenarios/{slug}` and the external `source_url` (new tab, `rel="noopener"`).
- **Answer feedback (A2):** 👍/👎 under each assistant bubble; 👎 opens an optional reason
  field. State persists (returned on conversation reload).
- **Admin Analytics tab (C3):** top question terms, language split, catalog gaps, recent 👎,
  with a date-range selector.
- **PWA (D1):** web manifest + service worker (`frontend/public/`). App shell + Scenario
  Catalog cached (stale-while-revalidate) for offline reading; offline banner.
- **Voice input (D2):** Web Speech API mic button in the chat box; hidden when unsupported.
- **Export (D3):** download the active conversation as Markdown (incl. sources), client-side.

### 5.5 Upgrades 2026-10 (see `docs/archive/2026/research/upgrade-plan.md`)
- **Trust layer:** disclaimer under the chat input + one-time 3-step onboarding
  (`components/AiNotice.jsx`); source chips show their origin (catalog / knowledge base /
  web); an "ungrounded" note on unsupported answers; official hotlines 112 / 1173 / 1242
  (verified on my.gov.uz/ru/for-foreigners) in the footer and after a 👎.
- **Scenario detail:** breadcrumbs, official source link, "verified on" badge
  (`verified_at`), documents checklist with local progress (C1/C2), `.ics` reminder on a
  user-chosen date (C4), sticky "Ask the AI".
- **Design system (2026-12 redesign, PR #19 `docs/ux-audit-2026-12`):** `styles/design.css` is
  imported last and carries the tokens (`--ds-*`: #F5F6F8 page, white cards with a 1px #E3E6EA border and
  20px radius, no shadows, accent #0A6E78, 17px/1.6 body, tight large headings, 180ms motion) plus the
  `.ds-btn/.ds-card/.ds-chip/.ds-input/.ds-menu` primitives. Shared controls: `ActionMenu` («⋯», ARIA menu),
  `ReadingMenu` («Aa»: font size, high contrast, plain language), `AskButton` (the single ask CTA: `cta.ask` +
  `askAiTarget`). Icons only from `Icon.jsx`, no emoji in UI chrome, no `title=` tooltips. The old accent /
  chat-background theming is gone; `ThemeContext` keeps only the font scale. `i18n/unused.test.js` fails on
  locale keys no source file references.
- **Landing:** H1 "Har bir savolga — aniq yo'l." under the gold arch, `AskBox` (textarea + mic when
  SpeechRecognition exists + "So'rash", 4 example chips, "Ro'yxatdan o'tmasdan" when `guest_chat`, else a
  sign-in link), catalog groups (7 category cards → `/scenarios#<slug>`), `AppDownloadCard`, footer.
  Header: Katalog · So'rash · Bu qanday ishlaydi, «Aa», search, language segments, sign-in / avatar menu.
  **`/how`** (2026-12, replaces `/about` + `/guide`, which redirect to it): 3 steps with CSS phone mock-ups,
  "how an answer is made" in 4 stages, 4 principles, 4-row roadmap, `AppDownloadCard` (APK; hidden in
  standalone), one `cta.ask` button. Nav: Katalog, So'rash, Bu qanday ishlaydi (+ Admin). Footer: those three +
  Maxfiylik, help links (foreigners page per UI language), hotlines, Android link, one legal line `footer.legal`.
  **`/privacy`** is fully localized (`privacy.*`) and keeps a `privacy.draft` line until legal review.
- **Chat:** guest mode (`<Chat guest />`, nothing stored; one line above the composer + a "save your
  history" card after the third guest question), composer = textarea + mic (if supported) + one send/stop
  button (AbortController), no onboarding modal, one "new chat", conversation list grouped by date, header
  «⋯» (export, delete). Under each answer: two visible actions ("Foydali / Foydali emas") + «⋯» (read aloud
  when a voice exists, copy, share when `canShare()`, help), source chips with one link each, one quiet note
  line (ungrounded / answered-in-language), related questions ≤ 2 after the first answer only. Plain
  language is read from `govbot.plainLanguage` (set in ReadingMenu) on every send. `Chat.jsx` delegates to
  `src/chat/*` (ConversationList, ChatHeader, Composer, MessageList, Notices, hooks).
- **Catalog / topic (2026-12):** catalog grouped by category (`<section id={slug}>`, pills are anchors),
  search in `?q=`, empty state offers `cta.ask`; topic page: crumbs "Katalog › Category", one meta line
  (source host · verified/updated date), checklist only when present, actions row = `AskButton` + «⋯»
  (share, copy link, remind → `.ics` / native notification). `/profile`: account (name), language segments
  that apply at once, data export / delete, sign-out.
- **Android app card:** `config/app.json` (version, size, SHA-256, release URL) feeds `AppDownloadCard`
  (landing, `/how`, footer link); hidden when running standalone; iOS line when on iOS.
  Release assets live on GitHub Releases (`v2.0.2` = `GovBot-2.0.2.apk`, 77 MB, arm64 + armeabi-v7a,
  Android 7+). The Expo app's SSE client must send `Accept: text/event-stream, */*;q=0.8`: DRF negotiates
  the renderer before auth and answers a bare `text/event-stream` with 406 (the 2.0.0 chat bug).
- **Embeddable widget (D2):** `<script src="https://<site>/widget.js" data-lang="ru" async>`
  adds a floating button that opens `/embed` (guest chat, no site chrome) in an iframe.
  Always guest, even for signed-in visitors. Only `/embed` may be framed by other sites
  (`frame-ancestors *`); every other route sends `frame-ancestors 'self'` / `SAMEORIGIN`.
- **Global:** Ctrl/⌘+K search palette (`CommandPalette.jsx`), footer, skip link,
  `/privacy` (draft pending legal review), `ConfirmDialog` replacing `window.confirm`,
  accessible `Modal` (portal, focus trap, focus return), font size s/m/l/xl via ReadingMenu, Save-Data lite mode.
- **Admin:** side navigation + Overview (KPIs, stale scenarios, top gaps), scenario status
  workflow, revision history/restore, verified date, audience, checklist editor, Knowledge
  base tab.
- **Accessibility tokens** live in `styles/upgrades.css` (imported after `global.css`):
  every text/control token passes WCAG AA (contrast verified by formula). Uzbek okina ʻ
  falls back to a 2-glyph Noto Sans subset because Golos Text / Manrope lack U+02BB.

---

## 6. Environment variables

**Backend** (`backend/.env.example`): `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`,
`DATABASE_URL` (or `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_HOST`
/ `POSTGRES_PORT`), `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_EMBEDDING_MODEL`,
`OPENAI_MAX_TOKENS`, `OPENAI_TEMPERATURE`, `OPENAI_REASONING_EFFORT` (empty = classic model;
set for reasoning models such as `gpt-6-luna`: sends `reasoning_effort` + `max_completion_tokens` ≥ 4000
and no `temperature`), `OPENAI_TIMEOUT` (default 30 s), `OPENAI_MAX_RETRIES`
(default 1), `AUTH_THROTTLE` (10/min per IP), `AUTH_EMAIL_THROTTLE` (5/min per login email),
`FRONTEND_ORIGIN`, `ACCESS_TOKEN_LIFETIME_MIN`,
`REFRESH_TOKEN_LIFETIME_DAYS`, `CHAT_THROTTLE_BURST`, `CHAT_THROTTLE_SUSTAINED`,
`CHAT_MAX_MESSAGE_CHARS`, `RETRIEVAL_TOP_K`, `RETRIEVAL_MIN_SCORE`,
`KB_CHUNK_TOKENS`, `KB_CHUNK_OVERLAP`, `KB_EMBED_BATCH`, `KB_TICK_BATCH`, `KB_TICK_SECRET`,
`KB_FETCH_TIMEOUT`, `KB_FETCH_MAX_BYTES`, `KB_MAX_FILE_MB`, `KB_SEARCH_PROVIDER`,
`TAVILY_API_KEY`, `KB_SEARCH_DOMAINS`, `KB_SEARCH_MAX_RESULTS`, `CHAT_MODE`,
`GUEST_CHAT_ENABLED`, `GUEST_THROTTLE_BURST` (3/min), `GUEST_THROTTLE_SUSTAINED` (10/day),
`GUEST_THROTTLE_GLOBAL` (300/day, one cap for all guests), `GUEST_THROTTLE_RELATED`
(10/min), `NUM_PROXIES` (optional, unset),
`CHAT_AUTODETECT_LANGUAGE`, `CONVERSATION_RETENTION_DAYS`, `ADMIN_CAN_READ_CONVERSATIONS`,
`SCENARIO_STALE_DAYS`,
`LLM_COOLDOWN_SECONDS` (default 120; seconds to skip OpenAI after a failure, 0 = off). Billing (all optional, empty = disabled): `PAYME_MERCHANT_ID`, `PAYME_MERCHANT_KEY`, `PAYME_TEST_KEY`, `PAYME_CHECKOUT_URL` (sandbox `https://test.paycom.uz`), `CLICK_SERVICE_ID`, `CLICK_MERCHANT_ID`, `CLICK_SECRET_KEY`, `CLICK_MERCHANT_USER_ID`, `BILLING_WEBHOOK_THROTTLE` (default 600/min).

**Frontend** (`frontend/.env.example`): `VITE_API_BASE_URL` (`/api` in production — same-origin).

Root `.env.example` aggregates the values docker-compose needs. Nothing sensitive is ever
hardcoded or committed — only `.env.example` templates are committed; real `.env` is
git-ignored.

---

## 7. Docker
- `backend/Dockerfile` — Python 3.12 slim, install requirements, run migrations, start
  gunicorn (dev compose may use `runserver`).
- `frontend/Dockerfile` — multi-stage: Node build → nginx serves the static build.
- Root `docker-compose.yml` — `db` (postgres:16, named volume), `backend` (depends on db,
  migrates on start, seeds, exposes 8000), `frontend` (nginx, exposes 80→5173). Uses env
  files. `docker compose up` brings up a working stack.

---

## 7a. Mobile app (Expo, `app/`)
- `app/` — the shipped Android app (2.0.x): React Native + Expo SDK 58, expo-router, TypeScript,
  app id `uz.govbot.app`. It is a native client of the same API (`https://govbot-web.vercel.app/api`),
  so **installed apps cannot be updated by a server deploy**: never change API response shapes,
  field names, status codes or error formats without a compatibility path. Refresh token in
  expo-secure-store, SSE via `expo/fetch` (must send `Accept: text/event-stream, */*;q=0.8`),
  locales in `app/src/i18n` kept identical to `frontend/src/i18n` (parity test).
- Build: `cd app && npx expo prebuild --platform android --clean --no-install`, then in
  `app/android`: `./gradlew assembleRelease` (JDK 21 + Android SDK 36). Release signing reads
  `~/.govbot/keystore.properties` (plugin `app/plugins/withReleaseSigning.js`); the keystore is
  never committed. Bump `version`/`versionCode` in `app/app.json`, publish the APK as a GitHub
  Release and update `frontend/src/config/app.json`.
- The earlier Capacitor WebView shell (`mobile/`, APK 1.x) was removed in 2026-12; the Expo app keeps
  the same app id, so it upgrades 1.x installs in place.
- iOS needs Xcode + an Apple Developer account (not set up yet).

## 8. Quality bar
- Backend: clear DRF serializers/viewsets, proper status codes, input validation, no N+1
  on conversation/message lists (use `select_related`/`prefetch_related`).
- Frontend: no console errors, loading + empty states, graceful API/auth failure handling.
- Tests (pytest + pytest-django): email+password auth flow (register/login/refresh), message creation
  (mocked OpenAI), scenario list/filter.

---

## 9. Build order (sequential; status update after each phase)
1. `CLAUDE.md`, `.gitignore`, root `README.md` skeleton, `.env.example`.
2. Django project + apps (`config`, `accounts`, `chat`, `scenarios`), custom user model,
   settings wired to env, PostgreSQL, CORS, DRF, SimpleJWT. `migrate` succeeds.
3. Email+password → JWT auth (`accounts`) + `/auth/me`.
4. `scenarios` models, admin, serializers, public endpoints, multilingual seed command.
5. `chat` models, OpenAI service (mockable), chat endpoints (streaming via SSE).
6. Backend tests; confirm everything runs.
7. Vite + React frontend: routing, auth context, axios client, i18n with 3 locales.
8. Login, Landing, Chat, Scenario Catalog, Scenario Detail pages.
9. Dockerfiles + `docker-compose.yml`; verify `docker compose up`. Finalize `README.md`.

---

## 10. Conventions
- Python: 4-space indent, type hints where helpful, Django app-local `urls.py` included
  into `config/urls.py` under `/api/`.
- JS: functional components, hooks, named exports for helpers, default export for page/
  component modules. ES modules.
- Commit secrets never. Document every env var in `.env.example`.
- Language fallback order everywhere: requested → uz → en → ru → first available.
