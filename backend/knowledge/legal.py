"""Article-aware chunking for legislation (``KnowledgeSource.LEGAL`` sources from lex.uz).

Codes and laws are split on their article headings — ``Статья 12.`` (ru), ``12-modda.``
(uz-Latn), ``12-модда.`` (uz-Cyrl) — so every chunk is one article (long articles are split
further, each piece keeping the heading) and retrieval can cite "статья N". Documents without
article headings (administrative regulations, resolutions) fall back to the generic size-based
chunker. The document title is prepended to the embedding input only, so the vector knows which
act an article belongs to while the stored chunk text stays the act's own wording.
"""
import re
from dataclasses import dataclass

from . import chunking

DEFAULT_MAX_WORDS = 350
DEFAULT_OVERLAP = 40
MAX_HEADING_CHARS = 255
MIN_ARTICLES = 2
# Some acts put a whole article on its heading line; past this, only "N-modda." stays the heading.
MAX_HEADING_WORDS = 30

_ARTICLE_NO = r"\d+(?:[-–]\d+)*"
ARTICLE_HEADING_RE = re.compile(
    rf"^[ \t]*(?P<label>Статья[ \t]+(?P<ru>{_ARTICLE_NO})\.|(?P<uz>{_ARTICLE_NO})-(?:modda|модда)\.)[^\n]*$",
    re.MULTILINE | re.IGNORECASE,
)
_ARTICLE_KEY_RE = re.compile(rf"(?:Статья\s+({_ARTICLE_NO})|({_ARTICLE_NO})-(?:modda|модда))", re.IGNORECASE)
# lex.uz renders "see the previous edition" links as standalone lines; they carry no law.
_EDITION_NOTE_RE = re.compile(
    r"^[ \t]*(?:См\. предыдущую редакцию|Oldingi tahrirga qarang|Олдинги таҳрирга қаранг)\.?[ \t]*\n?",
    re.MULTILINE | re.IGNORECASE,
)
_BLANK_LINES_RE = re.compile(r"\n{3,}")


@dataclass(frozen=True)
class LegalChunk:
    heading: str
    text: str
    embed_input: str


def clean_legal_text(text: str) -> str:
    """Drop lex.uz edition-link lines and collapse runs of blank lines."""
    text = _EDITION_NOTE_RE.sub("", text or "")
    return _BLANK_LINES_RE.sub("\n\n", text).strip()


def split_articles(text: str) -> list[tuple[str, str]] | None:
    """Split ``text`` into ``[(heading, body)]`` by article headings.

    The text before the first article (title, preamble, section headings) is kept as a section
    with an empty heading when non-empty. Returns ``None`` when the text has fewer than
    ``MIN_ARTICLES`` article headings — it isn't article-structured.
    """
    matches = list(ARTICLE_HEADING_RE.finditer(text or ""))
    if len(matches) < MIN_ARTICLES:
        return None
    sections: list[tuple[str, str]] = []
    preamble = text[: matches[0].start()].strip()
    if preamble:
        sections.append(("", preamble))
    for i, match in enumerate(matches):
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        heading = match.group(0).strip()
        body = text[match.end():end].strip()
        if len(heading.split()) > MAX_HEADING_WORDS:
            label = match.group("label").strip()
            body = f"{heading[len(label):].strip()}\n{body}".strip()
            heading = label
        sections.append((heading, body))
    return sections


def article_key(heading: str) -> str:
    """Language-independent article number from a heading (``"131-1"``), or ``""``."""
    match = _ARTICLE_KEY_RE.search(heading or "")
    if not match:
        return ""
    return (match.group(1) or match.group(2)).replace("–", "-")


def _make_chunk(title: str, heading: str, body: str) -> LegalChunk:
    text = f"{heading}\n{body}".strip() if heading else body.strip()
    return LegalChunk(
        heading=heading[:MAX_HEADING_CHARS],
        text=text,
        embed_input=f"{title}\n{text}" if title else text,
    )


def build_chunks(
    title: str,
    text: str,
    max_words: int = DEFAULT_MAX_WORDS,
    overlap: int = DEFAULT_OVERLAP,
) -> list[LegalChunk]:
    """Chunk one legal document: one chunk per article, or size-based when it has no articles."""
    text = clean_legal_text(text)
    sections = split_articles(text)
    if sections is None:
        return [_make_chunk(title, "", piece) for piece in chunking.chunk_text(text, max_words, overlap)]

    chunks: list[LegalChunk] = []
    for heading, body in sections:
        pieces = chunking.chunk_text(body, max_words, overlap) if body else [""]
        for piece in pieces:
            if heading or piece:
                chunks.append(_make_chunk(title, heading, piece))
    return chunks
