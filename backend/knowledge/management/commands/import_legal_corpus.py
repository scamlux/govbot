"""Import legislation (lex.uz) into the Knowledge Base as ``LEGAL`` sources.

Input is JSONL (optionally .gz), one document per line, as produced by the corpus export:
``{external_id, group_key, title, url, language, kind, edition_date, snapshot_date, text}``.

Each document is upserted by ``external_id`` and indexed article-by-article (see
``knowledge.legal``). Re-running with the same file re-embeds nothing (checksum); changed
texts are rebuilt. ``--deactivate-missing`` retires legal sources absent from the file.
"""
import gzip
import json
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import connection

from knowledge import legal, vectorstore
from knowledge.indexing import index_source
from knowledge.models import KnowledgeSource

REQUIRED_FIELDS = ("external_id", "title", "text")
LANGUAGES = {"uz", "ru", "en"}
PROGRESS_EVERY = 25


def read_records(path: str):
    file = Path(path)
    if not file.exists():
        raise CommandError(f"file not found: {path}")
    opener = gzip.open if file.suffix == ".gz" else open
    with opener(file, "rt", encoding="utf-8") as fh:
        for line_no, line in enumerate(fh, start=1):
            if not line.strip():
                continue
            try:
                record = json.loads(line)
            except json.JSONDecodeError as exc:
                raise CommandError(f"line {line_no}: invalid JSON ({exc})") from exc
            missing = [f for f in REQUIRED_FIELDS if not record.get(f)]
            if missing:
                raise CommandError(f"line {line_no}: missing {', '.join(missing)}")
            yield record


def _database_vendor() -> str:
    return connection.vendor


def is_unchanged(source: KnowledgeSource | None, record: dict) -> bool:
    """True when an active, indexed source already holds exactly this text (nothing to do)."""
    return (
        source is not None
        and source.is_active
        and source.status == KnowledgeSource.STATUS_INDEXED
        and source.checksum == KnowledgeSource.compute_checksum(record["text"].strip())
    )


def upsert_source(record: dict) -> KnowledgeSource:
    language = record.get("language") if record.get("language") in LANGUAGES else "auto"
    fields = {
        "source_type": KnowledgeSource.LEGAL,
        "title": record["title"][:255],
        "url": (record.get("url") or "")[:1000],
        "language": language,
        "group_key": (record.get("group_key") or "")[:64],
        "raw_text": record["text"],
        "is_active": True,
    }
    source = KnowledgeSource.objects.filter(external_id=record["external_id"]).first()
    if source is None:
        return KnowledgeSource.objects.create(external_id=record["external_id"], **fields)
    for key, value in fields.items():
        setattr(source, key, value)
    source.save(update_fields=[*fields, "updated_at"])
    return source


class Command(BaseCommand):
    help = "Import lex.uz legislation JSONL(.gz) into the Knowledge Base as article-level chunks."

    def add_arguments(self, parser):
        parser.add_argument("path", help="JSONL or JSONL.gz export of the legislation corpus.")
        parser.add_argument("--kinds", default="", help="Comma-separated kinds to import (default: all).")
        parser.add_argument("--limit", type=int, default=0, help="Import at most N documents.")
        parser.add_argument("--dry-run", action="store_true", help="Count documents/chunks, write nothing.")
        parser.add_argument(
            "--deactivate-missing", action="store_true",
            help="Deactivate legal sources whose external_id is not in the file.",
        )

    def handle(self, *args, **opts):
        kinds = {k.strip() for k in opts["kinds"].split(",") if k.strip()}
        if opts["deactivate_missing"] and (kinds or opts["limit"]):
            raise CommandError("--deactivate-missing needs the full file: drop --kinds/--limit")
        if not opts["dry_run"] and _database_vendor() == "postgresql" and not vectorstore.pgvector_available():
            # Without pgvector every chunk would keep a ~25 KB JSON vector — enough to push a
            # small (e.g. 500 MB free-tier) database into read-only mode.
            raise CommandError("pgvector (embedding_vec column) is unavailable; refusing a bulk legal import")
        records = [r for r in read_records(opts["path"]) if not kinds or r.get("kind") in kinds]
        if opts["limit"]:
            records = records[: opts["limit"]]

        if opts["dry_run"]:
            chunks = sum(len(legal.build_chunks(r["title"], r["text"])) for r in records)
            self.stdout.write(f"dry run: {len(records)} documents, {chunks} chunks")
            return

        stats = {"indexed": 0, "unchanged": 0, "failed": 0, "chunks": 0}
        existing = {
            s.external_id: s
            for s in KnowledgeSource.objects.filter(
                source_type=KnowledgeSource.LEGAL, external_id__in=[r["external_id"] for r in records]
            ).defer("raw_text")
        }
        for n, record in enumerate(records, start=1):
            if is_unchanged(existing.get(record["external_id"]), record):
                stats["unchanged"] += 1
                continue
            source = upsert_source(record)
            stats["chunks"] += index_source(source)
            stats["failed" if source.status == KnowledgeSource.STATUS_FAILED else "indexed"] += 1
            if source.status == KnowledgeSource.STATUS_FAILED:
                self.stderr.write(f"failed {source.external_id}: {source.error[:200]}")
            if n % PROGRESS_EVERY == 0:
                self.stdout.write(f"{n}/{len(records)} documents…")

        if opts["deactivate_missing"]:
            keep = {r["external_id"] for r in records}
            retired = (
                KnowledgeSource.objects.filter(source_type=KnowledgeSource.LEGAL, is_active=True)
                .exclude(external_id__in=keep)
                .update(is_active=False)
            )
            self.stdout.write(f"deactivated {retired} legal sources missing from the file")

        self.stdout.write(f"done: {stats}")
