"""Sign-up behaves the way a real visitor expects (2026-12 fixes)."""

import pytest
from django.core.cache import cache
from django.urls import reverse
from rest_framework.test import APIClient

from accounts.models import User

pytestmark = pytest.mark.django_db

PASSWORD = "Str0ngPass!23"


@pytest.fixture(autouse=True)
def _fresh_throttle():
    cache.clear()  # the "auth" throttle (10/min per IP) would trip across these tests
    yield
    cache.clear()


def register(client=None, headers=None, **overrides):
    payload = {"email": "citizen@example.com", "password": PASSWORD, "full_name": "Test"}
    payload.update(overrides)
    payload = {k: v for k, v in payload.items() if v is not ...}
    return (client or APIClient()).post(
        reverse("register"), payload, format="json", **(headers or {})
    )


def login(email, password=PASSWORD):
    return APIClient().post(
        reverse("login"), {"email": email, "password": password}, format="json"
    )


def test_login_is_case_insensitive_after_mixed_case_signup():
    assert register(email="Ali.Valiyev@Gmail.com").status_code == 201
    assert User.objects.get().email == "ali.valiyev@gmail.com"
    for typed in ("Ali.Valiyev@Gmail.com", "ali.valiyev@gmail.com", " ALI.VALIYEV@GMAIL.COM "):
        assert login(typed).status_code == 200, typed


def test_duplicate_email_in_another_case_is_rejected_in_users_language():
    register(email="ali@example.com")
    resp = register(email="ALI@example.com", preferred_language="ru")
    assert resp.status_code == 400
    assert "уже есть" in resp.json()["email"][0]


@pytest.mark.parametrize(
    "password,needle",
    [("1234567", "8"), ("12345678", "raqam"), ("password1", "oddiy")],
)
def test_weak_passwords_rejected_with_uzbek_message_by_default(password, needle):
    resp = register(password=password)
    assert resp.status_code == 400
    assert needle in resp.json()["password"][0]
    assert not User.objects.exists()


def test_password_equal_to_email_name_is_rejected():
    resp = register(email="tashkentlik@example.com", password="tashkentlik", preferred_language="en")
    assert resp.status_code == 400
    assert "similar" in resp.json()["password"][0]


def test_language_from_accept_language_when_form_has_none():
    resp = register(
        email="bad", preferred_language=..., headers={"HTTP_ACCEPT_LANGUAGE": "ru-RU,ru;q=0.9"}
    )
    assert resp.status_code == 400
    assert "Неверный адрес" in resp.json()["email"][0]


def test_missing_fields_are_localized():
    resp = APIClient().post(
        reverse("register"), {"preferred_language": "en"}, format="json"
    )
    assert resp.status_code == 400
    body = resp.json()
    assert body["email"] == ["Enter your email."]
    assert body["password"] == ["Enter a password."]


def test_lenient_optional_fields():
    resp = register(full_name=None, preferred_language="en-US")
    assert resp.status_code == 201
    user = User.objects.get()
    assert user.full_name == "" and user.preferred_language == "en"

    resp = register(email="x2@example.com", full_name="  Aziz  ", preferred_language="xx")
    assert resp.status_code == 201
    assert resp.json()["user"]["full_name"] == "Aziz"
    assert resp.json()["user"]["preferred_language"] == "uz"


def test_email_is_trimmed():
    assert register(email="  Spaced@Example.com ").status_code == 201
    assert User.objects.get().email == "spaced@example.com"


def test_signup_and_login_record_last_login():
    register()
    first = User.objects.get().last_login
    assert first is not None
    login("citizen@example.com")
    assert User.objects.get().last_login >= first


def test_body_tokens_kept_for_mobile_clients():
    """The Android app (no X-Auth-Cookie) still gets both tokens in the body."""
    data = register().json()
    assert {"access", "refresh", "user"} <= set(data)


def test_race_on_unique_index_answers_400(monkeypatch):
    register()
    # Simulate the second of two simultaneous submits slipping past validate_email().
    from accounts import serializers as s

    monkeypatch.setattr(
        s.RegisterSerializer, "validate_email", lambda self, v: v.strip().lower()
    )
    resp = register(preferred_language="en")
    assert resp.status_code == 400
    assert "already exists" in resp.json()["email"][0]


def test_admin_created_users_are_lowercased_too():
    user = User.objects.create_user(email="Admin@GovBot.UZ", password=PASSWORD)
    assert user.email == "admin@govbot.uz"
    assert login("ADMIN@govbot.uz").status_code == 200
