"""
Django settings for the GovBot project.

Configuration is read from environment variables (see backend/.env.example).
A local SQLite fallback is used when no Postgres/DATABASE_URL config is present, so the
backend runs instantly in development.
"""
from datetime import timedelta
from pathlib import Path

import sys

import environ
from corsheaders.defaults import default_headers as default_cors_headers
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent

INSECURE_SECRET_KEY = "django-insecure-dev-only-change-me"


def require_secure_secret_key(debug: bool, secret_key: str) -> None:
    """S1 — refuse to run production on an insecure signing key.

    A guessable ``SECRET_KEY`` under ``DEBUG=False`` means forgeable JWTs and tamperable
    sessions, so we fail loudly at import rather than boot. We reject the empty string and
    **any** key carrying Django's ``django-insecure-`` marker prefix — this covers our own
    settings default, the different default baked into ``docker-compose.yml``, and any key
    left over from ``django-admin startproject``. In ``DEBUG`` these are fine for instant
    local dev. Kept as a pure function so the rule is unit-testable.
    """
    if not debug and (not secret_key or secret_key.startswith("django-insecure-")):
        raise ImproperlyConfigured(
            "SECRET_KEY is unset or an insecure development default (empty or "
            "'django-insecure-…') while DEBUG=False. Set a strong, unique SECRET_KEY in "
            "the environment before deploying."
        )

env = environ.Env(
    DEBUG=(bool, False),
    ALLOWED_HOSTS=(list, ["localhost", "127.0.0.1"]),
)

# Load backend/.env if present (does not override real environment variables).
environ.Env.read_env(BASE_DIR / ".env")

# ---------------------------------------------------------------------------
# Core
# ---------------------------------------------------------------------------
SECRET_KEY = env("SECRET_KEY", default=INSECURE_SECRET_KEY)
DEBUG = env("DEBUG")
ALLOWED_HOSTS = env("ALLOWED_HOSTS")

# Enforce the S1 guard on a real boot. Skipped under pytest, which sets up Django before
# the test env is fully applied — the rule itself is covered by tests/test_settings.py.
if "pytest" not in sys.modules:
    require_secure_secret_key(DEBUG, SECRET_KEY)

# ---------------------------------------------------------------------------
# Applications
# ---------------------------------------------------------------------------
INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # 3rd party
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",  # F2 — server-side logout
    "corsheaders",
    # local
    "accounts",
    "scenarios",
    "chat",
    "knowledge",
    "billing",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# ---------------------------------------------------------------------------
# Database
# ---------------------------------------------------------------------------
# Priority: DATABASE_URL -> discrete POSTGRES_* vars -> local SQLite fallback.
if env("DATABASE_URL", default=None):
    DATABASES = {"default": env.db("DATABASE_URL")}
elif env("POSTGRES_DB", default=None):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": env("POSTGRES_DB"),
            "USER": env("POSTGRES_USER", default="postgres"),
            "PASSWORD": env("POSTGRES_PASSWORD", default=""),
            "HOST": env("POSTGRES_HOST", default="localhost"),
            "PORT": env("POSTGRES_PORT", default="5432"),
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }

# Reuse Postgres connections across requests instead of opening one per request
# (a cheap latency win under load). Health-check a pooled connection before reuse so a
# stale/closed socket is transparently replaced. Skipped for the sqlite dev fallback.
if DATABASES["default"]["ENGINE"] != "django.db.backends.sqlite3":
    DATABASES["default"]["CONN_MAX_AGE"] = env.int("DB_CONN_MAX_AGE", default=600)
    DATABASES["default"]["CONN_HEALTH_CHECKS"] = True

# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------
AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    # QA-03 — reject passwords that are a variant of the email (e.g. "name" + "domain").
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
]

# ---------------------------------------------------------------------------
# DRF + SimpleJWT
# ---------------------------------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": (
        "rest_framework.permissions.IsAuthenticated",
    ),
    "DEFAULT_RENDERER_CLASSES": (
        "rest_framework.renderers.JSONRenderer",
    ),
    # A1 — throttle scopes are attached per-view (chat endpoints only); rates come
    # from env so ops can tighten limits without a code change.
    "DEFAULT_THROTTLE_RATES": {
        "chat_burst": env("CHAT_THROTTLE_BURST", default="20/min"),
        "chat_sustained": env("CHAT_THROTTLE_SUSTAINED", default="500/day"),
        # Anti–brute-force on login/register (by IP). Env-tunable.
        "auth": env("AUTH_THROTTLE", default="10/min"),
        # QA-01 — login attempts per target email, whatever IP/X-Forwarded-For they carry.
        "auth_email": env("AUTH_EMAIL_THROTTLE", default="5/min"),
        # B1 — anonymous guest chat (only active when GUEST_CHAT_ENABLED). Per client IP:
        # a burst and a daily window. Defaults are deliberately tight.
        "guest_burst": env("GUEST_THROTTLE_BURST", default="3/min"),
        "guest_sustained": env("GUEST_THROTTLE_SUSTAINED", default="10/day"),
        # B1 — the real cost ceiling: ONE shared counter for all guests combined. Per-IP
        # limits can be dodged by spoofing X-Forwarded-For on direct requests to the API;
        # this cannot. At ~$0.0005 per gpt-4o-mini answer, 300/day is roughly $0.15/day.
        "guest_global": env("GUEST_THROTTLE_GLOBAL", default="300/day"),
        # Related-question chips for guests (cheap, keyword/embedding only) — own bucket so
        # it does not eat the chat allowance.
        "guest_related": env("GUEST_THROTTLE_RELATED", default="10/min"),
        # D1 — Telegram bot, keyed by Telegram chat id.
        "telegram": env("TELEGRAM_THROTTLE", default="20/hour"),
        # Stage 2 — payment-provider callbacks (per IP; generous, providers retry).
        "billing_webhook": env("BILLING_WEBHOOK_THROTTLE", default="600/min"),
    },
}

# Number of trusted reverse proxies in front of Django, used by DRF to pick the client IP out
# of X-Forwarded-For for throttling. Unset (default) keeps DRF's historical behaviour. Set it
# only after measuring the real hop count behind Vercel + Render (see docs/research).
NUM_PROXIES = env.int("NUM_PROXIES", default=None)
if NUM_PROXIES is not None:
    REST_FRAMEWORK["NUM_PROXIES"] = NUM_PROXIES

# ---------------------------------------------------------------------------
# Throttle counters need a cache SHARED by all gunicorn workers and surviving restarts.
# The Django default (per-process LocMemCache) gave each of the 3 workers its own counters
# (limits ~3x looser than configured) and reset them whenever Render's free tier slept —
# which makes any daily cap meaningless. A small DB-backed cache fixes both; the table is
# created by `manage.py createcachetable` in entrypoint.sh. Tests use the in-memory cache.
# ---------------------------------------------------------------------------
if "pytest" in sys.modules:
    CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
else:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.db.DatabaseCache",
            "LOCATION": "django_cache",
            # Large on purpose: culling deletes entries by key order and could otherwise
            # remove the global guest counter.
            "OPTIONS": {"MAX_ENTRIES": 100_000, "CULL_FREQUENCY": 3},
        }
    }

# F1 — refresh-token cookie (see accounts/cookies.py). Secure is explicit, not inferred.
AUTH_REFRESH_COOKIE_NAME = "govbot_refresh"
AUTH_REFRESH_COOKIE_PATH = "/api/auth/"
AUTH_REFRESH_COOKIE_SECURE = not DEBUG

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(
        minutes=env.int("ACCESS_TOKEN_LIFETIME_MIN", default=60)
    ),
    "REFRESH_TOKEN_LIFETIME": timedelta(
        days=env.int("REFRESH_TOKEN_LIFETIME_DAYS", default=7)
    ),
    "ROTATE_REFRESH_TOKENS": True,
    # F2 — a rotated refresh token is revoked, and /auth/logout/ revokes the current one.
    # The SPA serialises refreshes through a single in-flight promise (api/client.js), so
    # two tabs racing a refresh share one call instead of revoking each other.
    "BLACKLIST_AFTER_ROTATION": True,
    "AUTH_HEADER_TYPES": ("Bearer",),
    # Record sign-ins so the admin "Users" table shows real last-login dates.
    "UPDATE_LAST_LOGIN": True,
}

# ---------------------------------------------------------------------------
# CORS
# ---------------------------------------------------------------------------
# FRONTEND_ORIGIN accepts a single origin OR a comma-separated list (prod + previews),
# each normalised (trimmed, no trailing slash) so a stray "/" can't silently break CORS.
_frontend_origins = [
    o.strip().rstrip("/")
    for o in env("FRONTEND_ORIGIN", default="http://localhost:5173").replace(" ", ",").split(",")
    if o.strip()
]
FRONTEND_ORIGIN = _frontend_origins[0] if _frontend_origins else "http://localhost:5173"
CORS_ALLOWED_ORIGINS = list(
    {
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        *_frontend_origins,
    }
)
# Auto-trust Vercel deployments (the documented frontend host) so the SPA and its preview
# URLs work without hand-wiring the exact origin — the same "trust the PaaS host" pattern
# used for Render/Railway below. Auth is a Bearer token in localStorage, not a cookie, so
# this doesn't open a credentialed-cookie surface. To lock it to one origin, set
# FRONTEND_ORIGIN to the exact URL and remove this regex.
CORS_ALLOWED_ORIGIN_REGEXES = [r"^https://[a-z0-9-]+\.vercel\.app$"]
# The SPA authenticates with a Bearer header and (F1) a same-origin cookie — never with
# cross-origin credentialed requests — so credentialed CORS is switched off. Otherwise any
# *.vercel.app site allowed above could make credentialed calls to the API.
CORS_ALLOW_CREDENTIALS = False
# The SPA sends X-Auth-Cookie: 1 on every API call (F1 opt-in). A build that still points
# at the API cross-origin must not fail its CORS preflight because of it.
CORS_ALLOW_HEADERS = (*default_cors_headers, "x-auth-cookie")

# Trusted origins for unsafe (POST) requests to Django admin behind a proxy. Django 5
# accepts a wildcard subdomain here, so Vercel preview URLs are covered too.
CSRF_TRUSTED_ORIGINS = env.list(
    "CSRF_TRUSTED_ORIGINS", default=[*_frontend_origins, "https://*.vercel.app"]
)

# Respect the X-Forwarded-Proto header set by the nginx reverse proxy / PaaS load balancer.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

# On Railway the public hostname is injected as RAILWAY_PUBLIC_DOMAIN. Auto-trust it so a
# deploy needs no manual ALLOWED_HOSTS/CSRF wiring (the domain isn't known until deploy).
_railway_domain = env("RAILWAY_PUBLIC_DOMAIN", default="")
if _railway_domain:
    ALLOWED_HOSTS = list({*ALLOWED_HOSTS, _railway_domain})
    CSRF_TRUSTED_ORIGINS = list({*CSRF_TRUSTED_ORIGINS, f"https://{_railway_domain}"})

# Same idea for Render, which injects the service hostname as RENDER_EXTERNAL_HOSTNAME.
_render_host = env("RENDER_EXTERNAL_HOSTNAME", default="")
if _render_host:
    ALLOWED_HOSTS = list({*ALLOWED_HOSTS, _render_host})
    CSRF_TRUSTED_ORIGINS = list({*CSRF_TRUSTED_ORIGINS, f"https://{_render_host}"})

# ---------------------------------------------------------------------------
# OpenAI
# ---------------------------------------------------------------------------
OPENAI_API_KEY = env("OPENAI_API_KEY", default="")
OPENAI_MODEL = env("OPENAI_MODEL", default="gpt-4o-mini")
# Embedding model used for RAG grounding of chat answers against the Scenario Catalog.
OPENAI_EMBEDDING_MODEL = env("OPENAI_EMBEDDING_MODEL", default="text-embedding-3-small")
OPENAI_MAX_TOKENS = env.int("OPENAI_MAX_TOKENS", default=1200)
OPENAI_TEMPERATURE = env.float("OPENAI_TEMPERATURE", default=0.3)
# QA-04 — the SDK default (600 s, 2 retries) let one hung OpenAI call hold a gunicorn thread
# for minutes before the breaker could open. Seconds per request / between stream chunks.
OPENAI_TIMEOUT = env.float("OPENAI_TIMEOUT", default=30.0)
OPENAI_MAX_RETRIES = env.int("OPENAI_MAX_RETRIES", default=1)

# ---------------------------------------------------------------------------
# Chat input hardening (S3) + RAG retrieval knobs (B4)
# ---------------------------------------------------------------------------
# Max characters accepted for a single chat message (server-enforced; the UI mirrors it).
CHAT_MAX_MESSAGE_CHARS = env.int("CHAT_MAX_MESSAGE_CHARS", default=4000)
# Retrieval tunables: how many grounding snippets to inject and the cosine floor below
# which a scenario is treated as irrelevant.
RETRIEVAL_TOP_K = env.int("RETRIEVAL_TOP_K", default=3)
RETRIEVAL_MIN_SCORE = env.float("RETRIEVAL_MIN_SCORE", default=0.28)

# ---------------------------------------------------------------------------
# Chat behaviour flags (all safe-by-default: nothing new is exposed until enabled)
# ---------------------------------------------------------------------------
# E5 — kill-switch. "ai" (default) answers with the LLM; "catalog_only" never calls the
# LLM and replies with links to matching catalog scenarios instead.
CHAT_MODE = env("CHAT_MODE", default="ai")
# P0 — circuit breaker: after an OpenAI failure, skip the call for this many seconds and
# answer from the catalog (0 disables the breaker). Shared via the Django cache.
LLM_COOLDOWN_SECONDS = env.int("LLM_COOLDOWN_SECONDS", default=120)
# B1 — anonymous guest chat (stateless, nothing stored). Off by default because every
# guest message spends OpenAI budget; IP-throttled by GUEST_THROTTLE_* when on.
GUEST_CHAT_ENABLED = env.bool("GUEST_CHAT_ENABLED", default=False)
# A7 — answer in the language the question is written in when it is detected confidently.
CHAT_AUTODETECT_LANGUAGE = env.bool("CHAT_AUTODETECT_LANGUAGE", default=True)
# F4 — conversations untouched for this many days are deleted by `purge_conversations`
# (0 = keep forever). Run the command from a cron/scheduled job.
CONVERSATION_RETENTION_DAYS = env.int("CONVERSATION_RETENTION_DAYS", default=0)
# F4 — whether staff may read message bodies in the admin conversation viewer. When off,
# staff still see metadata (who/when/how many) but bodies are redacted.
ADMIN_CAN_READ_CONVERSATIONS = env.bool("ADMIN_CAN_READ_CONVERSATIONS", default=True)
# E4 — a scenario whose verification is older than this is flagged as stale in the admin.
SCENARIO_STALE_DAYS = env.int("SCENARIO_STALE_DAYS", default=90)

# ---------------------------------------------------------------------------
# D1 — Telegram bot (off until TELEGRAM_BOT_TOKEN is set)
# ---------------------------------------------------------------------------
TELEGRAM_BOT_TOKEN = env("TELEGRAM_BOT_TOKEN", default="")
# Secret Telegram echoes in X-Telegram-Bot-Api-Secret-Token; requests without it are refused.
TELEGRAM_WEBHOOK_SECRET = env("TELEGRAM_WEBHOOK_SECRET", default="")

# ---------------------------------------------------------------------------
# Stage 2 — billing (all optional; billing stays disabled until prices AND keys are set)
# ---------------------------------------------------------------------------
# Payme: callbacks enabled by PAYME_MERCHANT_KEY; checkout links also need PAYME_MERCHANT_ID.
PAYME_MERCHANT_ID = env("PAYME_MERCHANT_ID", default="")
PAYME_MERCHANT_KEY = env("PAYME_MERCHANT_KEY", default="")
PAYME_TEST_KEY = env("PAYME_TEST_KEY", default="")
# Override for the sandbox, e.g. https://test.paycom.uz (default https://checkout.paycom.uz).
PAYME_CHECKOUT_URL = env("PAYME_CHECKOUT_URL", default="")
# Click: callbacks need CLICK_SERVICE_ID + CLICK_SECRET_KEY; checkout links also CLICK_MERCHANT_ID.
CLICK_SERVICE_ID = env("CLICK_SERVICE_ID", default="")
CLICK_MERCHANT_ID = env("CLICK_MERCHANT_ID", default="")
CLICK_SECRET_KEY = env("CLICK_SECRET_KEY", default="")
CLICK_MERCHANT_USER_ID = env("CLICK_MERCHANT_USER_ID", default="")

# ---------------------------------------------------------------------------
# Knowledge Base ingestion (admin-managed RAG sources)
# ---------------------------------------------------------------------------
KB_CHUNK_TOKENS = env.int("KB_CHUNK_TOKENS", default=800)
KB_CHUNK_OVERLAP = env.int("KB_CHUNK_OVERLAP", default=100)
KB_EMBED_BATCH = env.int("KB_EMBED_BATCH", default=64)
# Sources processed per reindex tick (bounded so each web request stays short on free infra).
KB_TICK_BATCH = env.int("KB_TICK_BATCH", default=1)
# Shared secret guarding the pg_cron-called tick endpoint (unset ⇒ endpoint refuses all).
KB_TICK_SECRET = env("KB_TICK_SECRET", default="")
# Server-side URL fetch limits (SSRF-guarded fetcher).
KB_FETCH_TIMEOUT = env.int("KB_FETCH_TIMEOUT", default=15)
KB_FETCH_MAX_BYTES = env.int("KB_FETCH_MAX_BYTES", default=5 * 1024 * 1024)
KB_MAX_FILE_MB = env.int("KB_MAX_FILE_MB", default=20)

# Live web-search fallback (Phase C) — off by default; app is unaffected until configured.
KB_SEARCH_PROVIDER = env("KB_SEARCH_PROVIDER", default="none")  # none | tavily
TAVILY_API_KEY = env("TAVILY_API_KEY", default="")
KB_SEARCH_DOMAINS = env("KB_SEARCH_DOMAINS", default="gov.uz,uz")
KB_SEARCH_MAX_RESULTS = env.int("KB_SEARCH_MAX_RESULTS", default=3)

# ---------------------------------------------------------------------------
# i18n / tz
# ---------------------------------------------------------------------------
LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Tashkent"
USE_I18N = True
USE_TZ = True

# ---------------------------------------------------------------------------
# Static
# ---------------------------------------------------------------------------
STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage",
    },
}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# ---------------------------------------------------------------------------
# Production security hardening (only when DEBUG is off, so local dev over http
# is never forced onto https). All individually overridable via env.
# ---------------------------------------------------------------------------
if not DEBUG and "pytest" not in sys.modules:
    SECURE_SSL_REDIRECT = env.bool("SECURE_SSL_REDIRECT", default=True)
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_CONTENT_TYPE_NOSNIFF = True
    SECURE_HSTS_SECONDS = env.int("SECURE_HSTS_SECONDS", default=60 * 60 * 24 * 365)
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True

# ---------------------------------------------------------------------------
# Logging — surface warnings/errors on stdout so they show up in container logs
# (Railway/Docker) instead of being silently swallowed in production.
# ---------------------------------------------------------------------------
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "simple": {"format": "%(asctime)s %(levelname)s %(name)s %(message)s"},
    },
    "handlers": {
        "console": {"class": "logging.StreamHandler", "formatter": "simple"},
    },
    "root": {"handlers": ["console"], "level": "INFO"},
    "loggers": {
        "django": {"handlers": ["console"], "level": "INFO", "propagate": False},
        "chat": {"handlers": ["console"], "level": "INFO", "propagate": False},
    },
}
