import gzip
import json

import pytest
from django.core.management import CommandError, call_command

from knowledge import indexing
from knowledge.models import KnowledgeChunk, KnowledgeSource

pytestmark = pytest.mark.django_db

RU_TEXT = "Статья 1. Предмет\nКодекс регулирует отношения.\nСтатья 2. Задачи\nЗадачи кодекса."
UZ_TEXT = "1-modda. Predmet\nKodeks munosabatlarni tartibga soladi.\n2-modda. Vazifalar\nVazifalar."


class _FakeEmbed:
    def __init__(self):
        self.calls = 0
        self.inputs = []

    def __call__(self, texts):
        self.calls += 1
        self.inputs.extend(texts)
        return [[1.0, 0.0, 0.0] for _ in texts]


@pytest.fixture
def fake_embed(monkeypatch):
    fake = _FakeEmbed()
    monkeypatch.setattr(indexing, "embed_texts", fake)
    return fake


def _record(external_id, language, text, **extra):
    return {
        "external_id": external_id,
        "group_key": "lex:100",
        "title": f"Кодекс {language}",
        "url": f"https://lex.uz/docs/{external_id.split(':')[1]}",
        "language": language,
        "kind": "code",
        "edition_date": "2026-10-15",
        "snapshot_date": "2026-11-07",
        "text": text,
        **extra,
    }


def _write(path, records):
    with gzip.open(path, "wt", encoding="utf-8") as fh:
        for rec in records:
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
    return str(path)


def test_import_creates_legal_sources_with_article_chunks(tmp_path, fake_embed):
    path = _write(tmp_path / "core.jsonl.gz", [_record("lex:100", "ru", RU_TEXT), _record("lex:-200", "uz", UZ_TEXT)])

    call_command("import_legal_corpus", path)

    sources = KnowledgeSource.objects.filter(source_type=KnowledgeSource.LEGAL).order_by("external_id")
    assert [s.external_id for s in sources] == ["lex:-200", "lex:100"]
    ru = KnowledgeSource.objects.get(external_id="lex:100")
    assert ru.status == KnowledgeSource.STATUS_INDEXED
    assert ru.group_key == "lex:100" and ru.language == "ru"
    assert ru.url == "https://lex.uz/docs/100"
    headings = list(ru.chunks.order_by("order").values_list("heading", flat=True))
    assert headings == ["Статья 1. Предмет", "Статья 2. Задачи"]
    assert all(c.embedding == [1.0, 0.0, 0.0] for c in KnowledgeChunk.objects.all())
    assert any(i.startswith("Кодекс ru\nСтатья 1. Предмет") for i in fake_embed.inputs)


def test_reimport_unchanged_does_not_reembed(tmp_path, fake_embed):
    path = _write(tmp_path / "core.jsonl.gz", [_record("lex:100", "ru", RU_TEXT)])
    call_command("import_legal_corpus", path)
    calls = fake_embed.calls

    call_command("import_legal_corpus", path)

    assert fake_embed.calls == calls
    assert KnowledgeSource.objects.count() == 1
    assert KnowledgeChunk.objects.count() == 2


def test_reimport_changed_text_rebuilds_chunks(tmp_path, fake_embed):
    call_command("import_legal_corpus", _write(tmp_path / "a.jsonl.gz", [_record("lex:100", "ru", RU_TEXT)]))
    changed = RU_TEXT + "\nСтатья 3. Новая\nНовая норма."

    call_command("import_legal_corpus", _write(tmp_path / "b.jsonl.gz", [_record("lex:100", "ru", changed)]))

    src = KnowledgeSource.objects.get(external_id="lex:100")
    assert src.chunk_count == 3
    assert src.chunks.count() == 3


def test_deactivate_missing_only_touches_legal_sources(tmp_path, fake_embed):
    call_command("import_legal_corpus", _write(tmp_path / "a.jsonl.gz", [
        _record("lex:100", "ru", RU_TEXT), _record("lex:300", "ru", RU_TEXT, group_key="lex:300"),
    ]))
    manual = KnowledgeSource.objects.create(source_type=KnowledgeSource.PASTE, raw_text="note")

    call_command(
        "import_legal_corpus", _write(tmp_path / "b.jsonl.gz", [_record("lex:100", "ru", RU_TEXT)]),
        "--deactivate-missing",
    )

    assert KnowledgeSource.objects.get(external_id="lex:100").is_active
    assert not KnowledgeSource.objects.get(external_id="lex:300").is_active
    manual.refresh_from_db()
    assert manual.is_active


def test_dry_run_writes_nothing(tmp_path, fake_embed):
    path = _write(tmp_path / "core.jsonl.gz", [_record("lex:100", "ru", RU_TEXT)])

    call_command("import_legal_corpus", path, "--dry-run")

    assert KnowledgeSource.objects.count() == 0
    assert fake_embed.calls == 0


def test_kind_filter(tmp_path, fake_embed):
    path = _write(tmp_path / "core.jsonl.gz", [
        _record("lex:100", "ru", RU_TEXT),
        _record("lex:400", "ru", "1. Утвердить регламент услуги.", kind="regulation", group_key="lex:400"),
    ])

    call_command("import_legal_corpus", path, "--kinds", "regulation")

    assert list(KnowledgeSource.objects.values_list("external_id", flat=True)) == ["lex:400"]


def test_admin_reindex_of_legal_source_keeps_article_chunks(tmp_path, fake_embed):
    call_command("import_legal_corpus", _write(tmp_path / "a.jsonl.gz", [_record("lex:100", "ru", RU_TEXT)]))
    src = KnowledgeSource.objects.get(external_id="lex:100")
    src.checksum = ""
    src.save(update_fields=["checksum"])

    indexing.index_source(src)

    headings = list(src.chunks.order_by("order").values_list("heading", flat=True))
    assert headings == ["Статья 1. Предмет", "Статья 2. Задачи"]


def test_embedding_failure_marks_legal_source_failed_and_retryable(tmp_path, monkeypatch):
    monkeypatch.setattr(indexing, "embed_texts", lambda texts: None)
    monkeypatch.setattr(indexing, "embeddings_enabled", lambda: True)
    path = _write(tmp_path / "core.jsonl.gz", [_record("lex:100", "ru", RU_TEXT)])

    call_command("import_legal_corpus", path)

    src = KnowledgeSource.objects.get(external_id="lex:100")
    assert src.status == KnowledgeSource.STATUS_FAILED
    assert src.checksum == ""  # a re-run must retry it, not skip it as unchanged
    assert src.chunks.count() == 0


def test_deactivate_missing_refuses_partial_imports(tmp_path, fake_embed):
    path = _write(tmp_path / "core.jsonl.gz", [_record("lex:100", "ru", RU_TEXT)])

    with pytest.raises(CommandError):
        call_command("import_legal_corpus", path, "--deactivate-missing", "--kinds", "code")
    with pytest.raises(CommandError):
        call_command("import_legal_corpus", path, "--deactivate-missing", "--limit", "1")


def test_refuses_postgres_without_pgvector(tmp_path, fake_embed, monkeypatch):
    from knowledge.management.commands import import_legal_corpus as cmd

    monkeypatch.setattr(cmd, "_database_vendor", lambda: "postgresql")
    monkeypatch.setattr(cmd.vectorstore, "pgvector_available", lambda: False)
    path = _write(tmp_path / "core.jsonl.gz", [_record("lex:100", "ru", RU_TEXT)])

    with pytest.raises(CommandError, match="pgvector"):
        call_command("import_legal_corpus", path)
    assert KnowledgeSource.objects.count() == 0


def test_unchanged_indexed_source_is_skipped_without_rewriting(tmp_path, fake_embed):
    path = _write(tmp_path / "core.jsonl.gz", [_record("lex:100", "ru", RU_TEXT)])
    call_command("import_legal_corpus", path)
    before = KnowledgeSource.objects.get(external_id="lex:100").updated_at

    call_command("import_legal_corpus", path)

    assert KnowledgeSource.objects.get(external_id="lex:100").updated_at == before


def test_failed_source_is_retried_on_next_run(tmp_path, fake_embed, monkeypatch):
    path = _write(tmp_path / "core.jsonl.gz", [_record("lex:100", "ru", RU_TEXT)])
    monkeypatch.setattr(indexing, "embed_texts", lambda texts: None)
    monkeypatch.setattr(indexing, "embeddings_enabled", lambda: True)
    call_command("import_legal_corpus", path)
    monkeypatch.setattr(indexing, "embed_texts", fake_embed)

    call_command("import_legal_corpus", path)

    src = KnowledgeSource.objects.get(external_id="lex:100")
    assert src.status == KnowledgeSource.STATUS_INDEXED
    assert src.chunks.count() == 2
