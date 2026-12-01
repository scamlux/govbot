# Legislation corpus (lex.uz)

`govbot_core.jsonl.gz` — the GovBot "core" slice of Uzbekistan legislation, imported into the
Knowledge Base by `manage.py import_legal_corpus` (runs in the background on every boot, see
`entrypoint.sh`; unchanged documents are skipped, so only the first deploy embeds).

- Constitution + Tax, Labour, Family, Civil (2 parts), Housing, Administrative Responsibility and
  Land codes; 323 administrative regulations of public services; 94 topical laws. uz + ru,
  435 documents → ~12.4k article-level chunks.
- Source: lex.uz (National Database of Legislation), snapshot 2026-10/11, via the HF dataset
  `Alii2004/lexuz-legislation` (CC-BY-4.0 compilation) and `LawCodex/uz`. Texts of normative acts
  are not copyrighted (Law ZRU-42, art. 8); LexUz editorial commentary is stripped.
- Built outside the repo: `~/dev/data/uz-legal` → `scripts/build_corpus.py`, `scripts/export_core.py`.
- Not an authoritative source: answers cite the lex.uz URL of each document.
