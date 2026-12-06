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


@pytest.mark.django_db
def test_kb_sql_prefilter_keeps_the_same_ranking(monkeypatch):
    """The SQL prefilter (on for PostgreSQL) must never drop a chunk the full scan would score.

    Data is lowercase so SQLite's ASCII-only LIKE folding is exact here.
    """
    from chat import retrieval
    from knowledge.models import KnowledgeChunk, KnowledgeSource

    src = KnowledgeSource.objects.create(title="Code", url="https://lex.uz/c", raw_text="x")
    texts = [
        "davlat boji toʻlov muddati",       # okina variant of the query word
        "soliq to'lov tartibi",             # ascii apostrophe
        "pasport almashtirish muddati",
        "boshqa mavzu haqida matn",         # no overlap
        "muddati va pasport",
    ]
    for i, text in enumerate(texts):
        KnowledgeChunk.objects.create(source=src, order=i, text=text)

    def ranking(prefilter):
        monkeypatch.setattr(retrieval, "_can_prefilter_in_sql", lambda *_: prefilter)
        return [(c.text, s) for c, s in retrieval._keyword_kb("pasport to’lov muddati", 5)]

    assert ranking(True) == ranking(False)
    assert len(ranking(True)) == 4


class _FakeConnection:
    def __init__(self, vendor):
        self.vendor = vendor


@pytest.mark.parametrize(
    "vendor,folds,tokens,expected",
    [
        ("postgresql", True, 3, True),     # Unicode-folding Postgres, short query
        ("postgresql", False, 3, False),   # C-locale Postgres: would drop «Паспорт»
        ("postgresql", True, 13, False),   # long pasted question: full scan is cheaper
        ("sqlite", True, 3, False),        # SQLite LIKE folds ASCII only
    ],
)
def test_kb_prefilter_gate(monkeypatch, vendor, folds, tokens, expected):
    import django.db

    from chat import retrieval

    monkeypatch.setattr(django.db, "connection", _FakeConnection(vendor))
    monkeypatch.setattr(retrieval, "_db_folds_unicode_case", lambda: folds)
    q_tokens = {f"word{i}" for i in range(tokens)}
    assert retrieval._can_prefilter_in_sql(q_tokens) is expected


@pytest.mark.django_db
def test_unicode_fold_probe_is_cached_and_safe(monkeypatch):
    from chat import retrieval

    monkeypatch.setattr(retrieval, "_unicode_fold_ok", None)
    first = retrieval._db_folds_unicode_case()  # SQLite: UPPER is ASCII-only -> False
    assert first is False
    monkeypatch.setattr(retrieval, "_UNICODE_FOLD_PROBE", "SELECT broken syntax (")
    assert retrieval._db_folds_unicode_case() is False  # cached, probe not re-run
    monkeypatch.setattr(retrieval, "_unicode_fold_ok", None)
    assert retrieval._db_folds_unicode_case() is False  # a failing probe disables the prefilter


@override_settings(
    OPENAI_MODEL="gpt-6-luna", OPENAI_REASONING_EFFORT="low", OPENAI_TEMPERATURE=0.3, OPENAI_MAX_TOKENS=1200
)
def test_completion_kwargs_for_a_reasoning_model():
    payload = [{"role": "user", "content": "hi"}]
    kwargs = services._completion_kwargs(payload, stream=True)
    assert kwargs == {
        "model": "gpt-6-luna",
        "messages": payload,
        "reasoning_effort": "low",
        "max_completion_tokens": services.REASONING_MIN_COMPLETION_TOKENS,
        "stream": True,
    }
    assert "temperature" not in kwargs and "max_tokens" not in kwargs


@override_settings(OPENAI_REASONING_EFFORT="medium", OPENAI_MAX_TOKENS=8000)
def test_reasoning_budget_never_below_configured_max():
    assert services._completion_kwargs([])["max_completion_tokens"] == 8000


@override_settings(
    OPENAI_MODEL="m", OPENAI_TEMPERATURE=0.3, OPENAI_MAX_TOKENS=1200, OPENAI_REASONING_EFFORT=""
)
def test_completion_kwargs_match_the_previous_inline_calls():
    payload = [{"role": "user", "content": "hi"}]
    assert services._completion_kwargs(payload) == {
        "model": "m", "messages": payload, "temperature": 0.3, "max_tokens": 1200,
    }
    assert services._completion_kwargs(payload, stream=True)["stream"] is True
