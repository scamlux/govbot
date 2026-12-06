"""Regression tests for the 2026-12-06 QA sweep (docs/research/qa-2026-12-06.md)."""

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
