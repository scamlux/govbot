"""Regression tests for the 2026-12-06 QA sweep (docs/archive/2026/research/qa-2026-12-06.md)."""

import pytest
from django.core.cache import cache
from django.test import override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from accounts.models import User
from chat.models import Conversation

pytestmark = pytest.mark.django_db

SSE_ONLY = "text/event-stream"


@pytest.fixture(autouse=True)
def _fresh_cache():
    cache.clear()  # throttles live in the cache
    yield
    cache.clear()


@pytest.fixture
def auth_client():
    user = User.objects.create_user(email="qa@example.com", password="Qa-strong-pass-1")
    client = APIClient()
    client.force_authenticate(user=user)
    return client, user


# --------------------------------------------------------------------------- #
# QA-02 — SSE endpoints must accept an honest `Accept: text/event-stream`
# --------------------------------------------------------------------------- #
def test_message_stream_accepts_event_stream_accept_header(auth_client):
    client, user = auth_client
    conv = Conversation.objects.create(user=user, language="en")
    resp = client.post(
        reverse("message-stream", args=[conv.id]),
        {"content": "Hello", "language": "en"},
        format="json",
        HTTP_ACCEPT=SSE_ONLY,
    )
    assert resp.status_code == 200
    assert resp["Content-Type"].startswith("text/event-stream")
    assert "event: done" in b"".join(resp.streaming_content).decode()


@override_settings(GUEST_CHAT_ENABLED=True)
def test_guest_stream_accepts_event_stream_accept_header():
    resp = APIClient().post(
        reverse("guest-stream"),
        {"content": "Hello", "language": "en", "history": []},
        format="json",
        HTTP_ACCEPT=SSE_ONLY,
    )
    assert resp.status_code == 200
    assert "event: done" in b"".join(resp.streaming_content).decode()


def test_stream_validation_error_is_still_json_with_sse_accept(auth_client):
    client, user = auth_client
    conv = Conversation.objects.create(user=user, language="en")
    resp = client.post(
        reverse("message-stream", args=[conv.id]),
        {"content": "   ", "language": "en"},
        format="json",
        HTTP_ACCEPT=SSE_ONLY,
    )
    assert resp.status_code == 400
    assert resp["Content-Type"].startswith("application/json")
    assert "content" in resp.json()


def test_stream_throttle_is_still_json_with_sse_accept(auth_client, monkeypatch):
    from chat.throttles import ChatBurstThrottle

    monkeypatch.setattr(ChatBurstThrottle, "get_rate", lambda self: "1/min")
    client, user = auth_client
    conv = Conversation.objects.create(user=user, language="ru")
    url = reverse("message-stream", args=[conv.id])
    payload = {"content": "Привет", "language": "ru"}
    first = client.post(url, payload, format="json", HTTP_ACCEPT=SSE_ONLY)
    b"".join(first.streaming_content)
    second = client.post(url, payload, format="json", HTTP_ACCEPT=SSE_ONLY)
    assert second.status_code == 429
    assert second["Content-Type"].startswith("application/json")
    assert second.json()["detail"]


def test_stream_non_json_body_still_415(auth_client):
    client, user = auth_client
    conv = Conversation.objects.create(user=user, language="en")
    resp = client.post(
        reverse("message-stream", args=[conv.id]),
        "hello",
        content_type="text/plain",
        HTTP_ACCEPT=SSE_ONLY,
    )
    assert resp.status_code == 415


# --------------------------------------------------------------------------- #
# QA-01 — login limit per target email, regardless of X-Forwarded-For
# --------------------------------------------------------------------------- #
def test_login_limit_per_email_survives_rotating_forwarded_for():
    client = APIClient()
    codes = []
    for i in range(8):
        resp = client.post(
            reverse("login"),
            {"email": "Victim@Example.com ", "password": "wrong-password-xyz"},
            format="json",
            HTTP_X_FORWARDED_FOR=f"10.9.{i}.{i}",
        )
        codes.append(resp.status_code)
    assert 429 in codes


def test_login_limit_per_email_ignores_letter_case():
    client = APIClient()
    variants = ["victim@example.com", "VICTIM@example.com", " Victim@Example.COM"] * 3
    codes = [
        client.post(
            reverse("login"),
            {"email": email, "password": "wrong-password-xyz"},
            format="json",
            HTTP_X_FORWARDED_FOR=f"10.8.0.{i}",
        ).status_code
        for i, email in enumerate(variants)
    ]
    assert 429 in codes


def test_login_email_limit_does_not_block_other_accounts():
    client = APIClient()
    for i in range(6):
        client.post(
            reverse("login"),
            {"email": "victim@example.com", "password": "wrong-password-xyz"},
            format="json",
            HTTP_X_FORWARDED_FOR=f"10.7.0.{i}",
        )
    User.objects.create_user(email="other@example.com", password="Other-strong-pass-1")
    resp = client.post(
        reverse("login"),
        {"email": "other@example.com", "password": "Other-strong-pass-1"},
        format="json",
        HTTP_X_FORWARDED_FOR="10.7.1.1",
    )
    assert resp.status_code == 200


# --------------------------------------------------------------------------- #
# QA-03 — password that is a variant of the email is refused, localized
# --------------------------------------------------------------------------- #
@pytest.mark.parametrize("password", ["qa13govbottest", "qa13govbot", "Qa13@govbot.test"])
def test_register_rejects_password_similar_to_email(password):
    resp = APIClient().post(
        reverse("register"),
        {"email": "qa13@govbot.test", "password": password, "preferred_language": "ru"},
        format="json",
    )
    assert resp.status_code == 400
    message = resp.json()["password"][0]
    assert any("а" <= ch <= "я" for ch in message.lower())  # Russian, not Django's English


def test_register_accepts_unrelated_strong_password():
    resp = APIClient().post(
        reverse("register"),
        {"email": "qa14@govbot.test", "password": "Lemon-River-7", "preferred_language": "ru"},
        format="json",
    )
    assert resp.status_code == 201


# --------------------------------------------------------------------------- #
# QA-04 — OpenAI client has an explicit timeout and retry budget
# --------------------------------------------------------------------------- #
def test_openai_client_uses_configured_timeout_and_retries(settings):
    from chat import services

    settings.OPENAI_API_KEY = "sk-test"
    settings.OPENAI_TIMEOUT = 12.5
    settings.OPENAI_MAX_RETRIES = 0
    client = services._client()
    assert client.timeout == 12.5
    assert client.max_retries == 0


# --------------------------------------------------------------------------- #
# QA-05 — a request-specific 400 does not open the breaker for everyone
# --------------------------------------------------------------------------- #
def _openai_error(cls, status):
    import httpx

    request = httpx.Request("POST", "https://api.openai.com/v1/chat/completions")
    if status is None:
        return cls(request=request)
    return cls("x", response=httpx.Response(status, request=request), body=None)


def test_bad_request_degrades_without_opening_breaker(settings):
    import openai

    from chat import services

    settings.LLM_COOLDOWN_SECONDS = 120
    services._record_llm_failure(_openai_error(openai.BadRequestError, 400))
    assert services.llm_breaker_open() is False


@pytest.mark.parametrize(
    "cls,status",
    [("APIConnectionError", None), ("RateLimitError", 429), ("InternalServerError", 500)],
)
def test_provider_failures_open_breaker(settings, cls, status):
    import openai

    from chat import services

    settings.LLM_COOLDOWN_SECONDS = 120
    services._record_llm_failure(_openai_error(getattr(openai, cls), status))
    assert services.llm_breaker_open() is True


# --------------------------------------------------------------------------- #
# QA-06 — a stream closed mid-answer still stores what was generated
# --------------------------------------------------------------------------- #
def test_stream_closed_midway_saves_partial_reply(auth_client):
    from chat.models import Message

    client, user = auth_client
    conv = Conversation.objects.create(user=user, language="en")
    resp = client.post(
        reverse("message-stream", args=[conv.id]),
        {"content": "Hello", "language": "en"},
        format="json",
    )
    frames = iter(resp.streaming_content)
    next(frames)  # meta
    next(frames)  # first delta
    next(frames)  # second delta
    resp.close()  # client went away (Stop, closed tab, sleeping phone)
    reply = Message.objects.get(conversation=conv, role=Message.ASSISTANT)
    assert reply.content.strip()
    assert len(reply.content.split()) == 2


# --------------------------------------------------------------------------- #
# QA-07 — only the newest HISTORY_LIMIT messages are loaded, oldest first
# --------------------------------------------------------------------------- #
def test_history_payload_is_newest_messages_in_order(auth_client):
    from chat import services
    from chat.models import Message
    from chat.views import _history_payload

    _, user = auth_client
    conv = Conversation.objects.create(user=user, language="en")
    for i in range(25):
        role = Message.USER if i % 2 == 0 else Message.ASSISTANT
        Message.objects.create(conversation=conv, role=role, content=f"m{i}")
    history = _history_payload(conv)
    assert len(history) == services.HISTORY_LIMIT
    assert [m["content"] for m in history] == [f"m{i}" for i in range(15, 25)]
    assert history[-1] == {"role": Message.USER, "content": "m24"}


# --------------------------------------------------------------------------- #
# QA-08 — the KB keyword scan never selects a source's raw_text
# --------------------------------------------------------------------------- #
def test_keyword_kb_scan_does_not_load_raw_text():
    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    from chat import retrieval
    from knowledge.models import KnowledgeChunk, KnowledgeSource

    src = KnowledgeSource.objects.create(
        title="Tax code", url="https://lex.uz/x", raw_text="article " * 5000
    )
    KnowledgeChunk.objects.create(
        source=src, order=0, text="tax payment deadline", embedding=[0.1] * 8
    )
    with CaptureQueriesContext(connection) as ctx:
        hits = retrieval._keyword_kb("tax deadline", 3)
    assert hits and hits[0][0].source.title == "Tax code"
    sql = " ".join(q["sql"] for q in ctx.captured_queries)
    assert "raw_text" not in sql
    assert '"embedding"' not in sql


# --------------------------------------------------------------------------- #
# QA-09 — the KB fetch guard refuses shared/CGNAT and v4-mapped private addresses
# --------------------------------------------------------------------------- #
@pytest.mark.parametrize(
    "address,public",
    [("100.64.1.1", False), ("::ffff:10.0.0.1", False), ("198.18.0.1", False), ("8.8.8.8", True)],
)
def test_fetch_guard_rejects_non_global_addresses(monkeypatch, address, public):
    import socket

    from knowledge import fetch

    family = socket.AF_INET6 if ":" in address else socket.AF_INET
    monkeypatch.setattr(
        fetch.socket, "getaddrinfo", lambda host, port: [(family, None, None, "", (address, 0))]
    )
    assert fetch.is_public_host("example.org") is public
