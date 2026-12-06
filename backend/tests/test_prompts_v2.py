"""Prompt v2 (chat/prompts.py) and the eval_answers spot-check command."""
from io import StringIO

import pytest
from django.core.management import call_command
from django.test import override_settings

from chat import prompts, services


@pytest.mark.parametrize("lang,name", [("uz", "Uzbek, Latin script"), ("ru", "Russian"), ("en", "English")])
def test_system_prompt_names_the_reply_language_and_today(lang, name):
    text = prompts.system_prompt(lang)
    assert f"Reply in {name}." in text
    assert prompts.today_in_tashkent() in text
    assert "clarifying" in text
    assert "very simple words" not in text


def test_uzbek_prompt_requires_the_okina():
    assert "U+02BB" in prompts.system_prompt("uz")


def test_prompt_asks_for_structure_not_just_brevity():
    text = prompts.system_prompt("ru")
    for part in ("**Documents**", "**Steps**", "Fees and deadlines", "Where to apply"):
        assert part in text
    assert "concisely" not in text.lower()


def test_plain_mode_adds_the_simple_language_rule():
    assert "very simple words" in prompts.system_prompt("en", plain=True)


def test_payload_uses_v2_for_every_language():
    for lang in ("uz", "ru", "en"):
        payload = services.build_payload([{"role": "user", "content": "hi"}], lang, snippets=[])
        assert payload[0]["content"] == prompts.system_prompt(lang)
        assert payload[1]["content"] == prompts.UNGROUNDED_INSTRUCTION


@pytest.mark.django_db
@override_settings(OPENAI_API_KEY="")
def test_eval_answers_runs_in_mock_mode_and_restores_settings():
    from django.conf import settings

    before = settings.OPENAI_REASONING_EFFORT
    out = StringIO()
    call_command("eval_answers", "--lang", "ru", "--limit", "2", "--effort", "low,medium", stdout=out)
    text = out.getvalue()
    assert "reasoning_effort = `low`" in text and "reasoning_effort = `medium`" in text
    assert text.count("### [ru") == 4  # 2 questions × 2 efforts
    assert "canned demo replies" in text
    assert settings.OPENAI_REASONING_EFFORT == before
