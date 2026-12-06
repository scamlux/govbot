"""Pins behaviour across the 2026-12 refactor (seed data file, shared reply helpers)."""

import pytest
from django.test import override_settings

from chat import services
from scenarios.management.commands import seed_scenarios

SNIPPETS = [
    {"origin": "scenario", "slug": "passport-renewal", "title": "Passport"},
    {"origin": "scenario", "slug": "passport-renewal", "title": "Passport (dup)"},
    {"origin": "kb", "slug": "", "title": "Law"},
]


def test_seed_catalog_loads_from_data_file():
    assert len(seed_scenarios.CATEGORIES) == 7
    assert len(seed_scenarios.SCENARIOS) == 35
    assert set(seed_scenarios.DISCLAIMER) == {"uz", "ru", "en"}
    assert set(seed_scenarios.Command.AUDIENCE) == {"citizen", "resident", "tourist"}
    assert seed_scenarios.Command.audience_for("tourist-visa") == ["tourist"]


@pytest.mark.parametrize("lang", ["uz", "ru", "en"])
def test_catalog_and_fallback_replies_differ_only_in_wording(lang):
    catalog = services.catalog_only_reply(SNIPPETS, lang)
    fallback = services.fallback_reply(SNIPPETS, lang)
    assert catalog.startswith(services.CATALOG_ONLY_INTRO[lang])
    assert fallback.startswith(services.FALLBACK_INTRO[lang])
    link = "- [Passport](/scenarios/passport-renewal)"
    assert catalog.count(link) == fallback.count(link) == 1  # deduplicated, KB skipped
    assert services.catalog_only_reply([], lang) == services.CATALOG_ONLY_EMPTY[lang]
    assert services.fallback_reply(None, lang) == services.FALLBACK_EMPTY[lang]


@override_settings(OPENAI_MODEL="m", OPENAI_TEMPERATURE=0.3, OPENAI_MAX_TOKENS=1200)
def test_completion_kwargs_match_the_previous_inline_calls():
    payload = [{"role": "user", "content": "hi"}]
    assert services._completion_kwargs(payload) == {
        "model": "m", "messages": payload, "temperature": 0.3, "max_tokens": 1200,
    }
    assert services._completion_kwargs(payload, stream=True)["stream"] is True
