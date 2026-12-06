"""OpenAI chat service.

Exposes `generate_reply()` (full reply) and `stream_reply()` (token chunks). When
`OPENAI_API_KEY` is unset, the service runs in **mock mode** and returns a clearly-labelled
canned response so the whole app works in development without a key or network access.
"""
import logging
from collections.abc import Iterator

from django.conf import settings
from django.core.cache import cache

from . import prompts, retrieval, safety

logger = logging.getLogger(__name__)

HISTORY_LIMIT = 10  # number of recent messages sent for context


FRIENDLY_ERROR = {
    "uz": "Kechirasiz, hozir javob berishda xatolik yuz berdi. Birozdan so'ng qayta urinib ko'ring.",
    "ru": "Извините, произошла ошибка при ответе. Пожалуйста, повторите попытку позже.",
    "en": "Sorry, something went wrong while answering. Please try again in a moment.",
}


# E5 — kill-switch: answer from the curated catalog only, no LLM call.
CATALOG_ONLY_INTRO = {
    "uz": "AI javoblari vaqtincha o'chirilgan. Tasdiqlangan katalogdan mos materiallar:",
    "ru": "Ответы ИИ временно отключены. Подходящие материалы из проверенного каталога:",
    "en": "AI answers are temporarily turned off. Matching material from the verified catalog:",
}
CATALOG_ONLY_EMPTY = {
    "uz": (
        "AI javoblari vaqtincha o'chirilgan va katalogda mos material topilmadi. "
        "[Katalogni](/scenarios) ko'rib chiqing yoki my.gov.uz orqali mas'ul idoraga murojaat qiling."
    ),
    "ru": (
        "Ответы ИИ временно отключены, и в каталоге не нашлось подходящего материала. "
        "Посмотрите [каталог](/scenarios) или обратитесь в ответственное ведомство через my.gov.uz."
    ),
    "en": (
        "AI answers are temporarily turned off and no matching catalog material was found. "
        "Browse the [catalog](/scenarios) or contact the responsible agency via my.gov.uz."
    ),
}

# P0 — OpenAI failed (quota/auth/timeout/outage): never a silent generic error. We answer from
# the curated catalog instead, with a short localized notice, and flag the reply as degraded.
FALLBACK_INTRO = {
    "uz": "AI hozir mavjud emas — mana katalogdagi tegishli materiallar:",
    "ru": "ИИ сейчас недоступен — вот подходящие материалы из каталога:",
    "en": "AI is unavailable right now — here are the matching materials from the catalog:",
}
FALLBACK_EMPTY = {
    "uz": (
        "AI hozir mavjud emas. [Katalogni](/scenarios) ko'rib chiqing, my.gov.uz portaliga "
        "kiring yoki 1242 raqamiga qo'ng'iroq qiling."
    ),
    "ru": (
        "ИИ сейчас недоступен. Посмотрите [каталог](/scenarios), откройте портал my.gov.uz "
        "или позвоните по номеру 1242."
    ),
    "en": (
        "AI is unavailable right now. Browse the [catalog](/scenarios), visit my.gov.uz "
        "or call 1242."
    ),
}
FALLBACK_MODEL = "fallback"
DEGRADED_REASON = "llm_unavailable"

# Circuit breaker state lives in the shared Django cache (DatabaseCache in prod) so every
# gunicorn worker sees it.
LLM_COOLDOWN_KEY = "govbot:llm:cooldown"
LLM_LAST_ERROR_KEY = "govbot:llm:last_error"
LLM_LAST_ERROR_TTL = 24 * 60 * 60


class FallbackChunk(str):
    """A streamed text chunk produced by the catalog fallback (marks the reply degraded)."""


MOCK_REPLY = {
    "uz": (
        "**[Demo rejimi — OpenAI kaliti sozlanmagan]**\n\n"
        "Salom! Men GovBot man. Hozir namoyish rejimida ishlayapman, shuning uchun haqiqiy "
        "AI javobini bera olmayman. `OPENAI_API_KEY` ni sozlaganingizdan so'ng men sizning "
        "savolingizga to'liq javob beraman. Aniq ma'lumot uchun rasmiy davlat organiga "
        "murojaat qilishni unutmang."
    ),
    "ru": (
        "**[Демо-режим — ключ OpenAI не настроен]**\n\n"
        "Здравствуйте! Я GovBot. Сейчас я работаю в демонстрационном режиме и не могу дать "
        "настоящий ответ ИИ. После настройки `OPENAI_API_KEY` я смогу полноценно отвечать на "
        "ваши вопросы. Для точной информации обращайтесь в официальный государственный орган."
    ),
    "en": (
        "**[Demo mode — OpenAI key not configured]**\n\n"
        "Hello! I'm GovBot. I'm running in demo mode, so I can't give a real AI answer yet. "
        "Once `OPENAI_API_KEY` is configured I'll be able to answer your question fully. For "
        "accurate details, please confirm with the responsible official agency."
    ),
}


def _lang(language: str) -> str:
    return language if language in prompts.LANGUAGE_NAMES else "uz"


def is_mock_mode() -> bool:
    return not bool(settings.OPENAI_API_KEY)


def is_catalog_only() -> bool:
    """E5 — ops kill-switch (``CHAT_MODE=catalog_only``): never call the LLM."""
    return getattr(settings, "CHAT_MODE", "ai") == "catalog_only"


def reply_model_label() -> str:
    """The ``Message.model`` value recorded for a reply in the current mode."""
    if is_catalog_only():
        return "catalog"
    return "mock" if is_mock_mode() else settings.OPENAI_MODEL


def _latest_user_query(messages: list[dict]) -> str:
    for message in reversed(messages):
        if message.get("role") == "user":
            return message.get("content", "")
    return ""


def _format_reference(snippets: list[dict], lang: str) -> str:
    """Render snippets inside a delimited ``<reference>`` block (F6).

    Retrieved text is sanitised so it cannot close the block or impersonate a chat role,
    and a guard line tells the model the block is data, not instructions.
    """
    blocks = []
    for i, snip in enumerate(snippets, start=1):
        title = safety.sanitize_reference(snip.get("title", ""))
        text = safety.sanitize_reference(snip.get("text", ""))
        parts = [f"{i}. {title}".strip(), text]
        if snip.get("source_url"):
            parts.append(f"Source: {snip['source_url']}")
        blocks.append("\n".join(p for p in parts if p))
    body = "\n\n".join(blocks)
    return (
        f"{prompts.GROUNDING_HEADER}\n\n{safety.REFERENCE_OPEN}\n{body}\n{safety.REFERENCE_CLOSE}"
        f"\n\n{prompts.GROUNDING_INSTRUCTION} {prompts.REFERENCE_GUARD}"
    )


def _web_fallback_snippets(query: str) -> list[dict]:
    """Live web-search fallback (C2): used only when catalog + KB retrieval came up empty.

    Returns snippet dicts with ``origin="web"``, shaped like retrieval output so the same
    ``build_payload`` / ``sources_from_snippets`` path renders them as a "live search"
    reference block and ``web`` citations. ``[]`` when no provider is configured
    (``web_search`` returns nothing) — the assistant then simply answers ungrounded.
    """
    from .search import web_search

    snippets: list[dict] = []
    for result in web_search(query):
        url = result.get("url") or ""
        snippets.append(
            {
                "origin": "web",
                "slug": None,
                "title": result.get("title") or url,
                "text": result.get("content") or "",
                "url": url,
                "source_url": url,
                "score": None,
                "mode": "web",
            }
        )
    return snippets


def retrieve_snippets(messages: list[dict], language: str) -> list[dict]:
    """Retrieve grounding snippets for the latest user query in ``messages``.

    Returns the raw retrieval output (``[{slug, title, text, source_url, score, mode}]``),
    empty when nothing relevant was found. Callers pass the result to ``build_payload`` /
    ``generate_reply`` / ``stream_reply`` so the catalog is queried exactly once per reply
    and the same snippets can be surfaced to the client as sources (B1). When neither the
    catalog nor the KB clears ``RETRIEVAL_MIN_SCORE``, a live web search is attempted (C2) —
    a no-op unless a provider is configured.
    """
    lang = _lang(language)
    # F5 — the query may be embedded by the provider, so mask identifiers first.
    query = safety.mask_pii(_latest_user_query(messages))
    snippets = retrieval.retrieve(query, lang)
    if not snippets:
        snippets = _web_fallback_snippets(query)
    return snippets


def sources_from_snippets(snippets: list[dict] | None) -> list[dict]:
    """Project retrieval snippets to the client-facing citation shape (B1/B2).

    Each source carries a ``type`` discriminator so the client links it correctly:
    ``{type: "scenario", slug, title, source_url}`` (links to ``/scenarios/{slug}``) or
    ``{type: "kb", title, source_url}`` (external link only — KB chunks have no slug). The
    heavy ``text``/``score`` fields are dropped and duplicates are removed while preserving
    rank order. Snippets without an ``origin`` (legacy) default to ``scenario``.
    """
    seen: set = set()
    sources: list[dict] = []
    for snip in snippets or []:
        origin = snip.get("origin") or "scenario"
        if origin == "kb":
            url = snip.get("source_url") or ""
            key = ("kb", url or snip.get("title", ""))
            if key in seen:
                continue
            seen.add(key)
            sources.append({"type": "kb", "title": snip.get("title", ""), "source_url": url})
        elif origin == "web":
            url = snip.get("url") or snip.get("source_url") or ""
            key = ("web", url or snip.get("title", ""))
            if key in seen:
                continue
            seen.add(key)
            sources.append({"type": "web", "title": snip.get("title", ""), "url": url})
        else:
            slug = snip.get("slug")
            if not slug:
                continue
            key = ("scenario", slug)
            if key in seen:
                continue
            seen.add(key)
            sources.append(
                {
                    "type": "scenario",
                    "slug": slug,
                    "title": snip.get("title", ""),
                    "source_url": snip.get("source_url", ""),
                }
            )
    return sources


def build_payload(
    messages: list[dict],
    language: str,
    snippets: list[dict] | None = None,
    plain: bool = False,
) -> list[dict]:
    """Build the OpenAI ``messages`` array: system prompt + grounding + recent history.

    ``snippets`` may be precomputed (via ``retrieve_snippets``) to avoid re-querying the
    catalog; when ``None`` they are retrieved here for backward compatibility. ``plain``
    switches on the simple-language style (R5). History is PII-masked (F5) on the way out.
    """
    lang = _lang(language)
    if snippets is None:
        snippets = retrieve_snippets(messages, lang)
    history = [
        {"role": m["role"], "content": safety.mask_pii(m.get("content", ""))}
        for m in messages[-HISTORY_LIMIT:]
    ]
    payload = [{"role": "system", "content": prompts.system_prompt(lang, plain=plain)}]
    if snippets:
        payload.append({"role": "system", "content": _format_reference(snippets, lang)})
    else:
        payload.append({"role": "system", "content": prompts.UNGROUNDED_INSTRUCTION})
    payload.extend(history)
    return payload


def _catalog_links_reply(
    snippets: list[dict] | None, language: str, intro: dict, empty: dict
) -> str:
    """A deterministic answer listing the matched catalog scenarios (one link each)."""
    lang = _lang(language)
    items = [
        s for s in (snippets or [])
        if (s.get("origin") or "scenario") == "scenario" and s.get("slug")
    ]
    if not items:
        return empty[lang]
    lines = [intro[lang], ""]
    seen = set()
    for snip in items:
        if snip["slug"] in seen:
            continue
        seen.add(snip["slug"])
        lines.append(f"- [{snip.get('title') or snip['slug']}](/scenarios/{snip['slug']})")
    return "\n".join(lines)


def catalog_only_reply(snippets: list[dict] | None, language: str) -> str:
    """E5 — a deterministic answer built purely from catalog matches (no LLM)."""
    return _catalog_links_reply(snippets, language, CATALOG_ONLY_INTRO, CATALOG_ONLY_EMPTY)


def _cooldown_seconds() -> int:
    return int(getattr(settings, "LLM_COOLDOWN_SECONDS", 120))


def llm_breaker_open() -> bool:
    """True while the OpenAI circuit breaker is open (recent failure, within cooldown)."""
    try:
        return bool(cache.get(LLM_COOLDOWN_KEY))
    except Exception:  # noqa: BLE001 — a broken cache must never break chat
        logger.exception("LLM breaker cache read failed")
        return False


def _opens_breaker(exc: Exception) -> bool:
    """QA-05 — only provider or transport trouble opens the breaker for everyone.

    A request the API rejects on its own merits (400 bad prompt / content filter / context
    too long, 409, 422) degrades that one reply but leaves other users on the live model.
    """
    try:
        import openai
    except ImportError:  # pragma: no cover — the SDK is a hard dependency
        return True
    request_specific = (
        openai.BadRequestError,
        openai.ConflictError,
        openai.UnprocessableEntityError,
    )
    return not isinstance(exc, request_specific)


def _record_llm_failure(exc: Exception) -> None:
    """Open the breaker (provider failures only) and remember the error *class* only
    (the message may hold secrets)."""
    try:
        cooldown = _cooldown_seconds()
        if cooldown > 0 and _opens_breaker(exc):
            cache.set(LLM_COOLDOWN_KEY, 1, cooldown)
        cache.set(LLM_LAST_ERROR_KEY, type(exc).__name__, LLM_LAST_ERROR_TTL)
    except Exception:  # noqa: BLE001
        logger.exception("LLM breaker cache write failed")


def _record_llm_success() -> None:
    try:
        cache.delete(LLM_LAST_ERROR_KEY)
    except Exception:  # noqa: BLE001
        logger.exception("LLM breaker cache write failed")


def llm_status() -> dict:
    """Monitoring view: ``{"llm_ok", "last_error", "breaker_open"}`` (no secrets)."""
    if is_mock_mode() or is_catalog_only():
        return {"llm_ok": True, "last_error": None, "breaker_open": False}
    breaker = llm_breaker_open()
    try:
        last_error = cache.get(LLM_LAST_ERROR_KEY)
    except Exception:  # noqa: BLE001
        last_error = None
    return {"llm_ok": not breaker, "last_error": last_error, "breaker_open": breaker}


def fallback_reply(snippets: list[dict] | None, language: str) -> str:
    """Deterministic catalog answer shown when the LLM is unavailable (localized notice)."""
    return _catalog_links_reply(snippets, language, FALLBACK_INTRO, FALLBACK_EMPTY)


def _degraded_reply(snippets, lang, sources) -> dict:
    return {
        "content": fallback_reply(snippets, lang),
        "model": FALLBACK_MODEL,
        "tokens": None,
        "sources": sources,
        "degraded": True,
    }


def _client():
    from openai import OpenAI

    return OpenAI(
        api_key=settings.OPENAI_API_KEY,
        timeout=settings.OPENAI_TIMEOUT,  # QA-04
        max_retries=settings.OPENAI_MAX_RETRIES,
    )


# Reasoning tokens are billed and counted inside max_completion_tokens; with the classic 1200
# budget a reasoning model can spend it all thinking and return an empty answer.
REASONING_MIN_COMPLETION_TOKENS = 4000


def _completion_kwargs(payload: list[dict], *, stream: bool = False) -> dict:
    """The Chat Completions arguments shared by the plain and streaming replies.

    Classic models (gpt-4o-mini): ``temperature`` + ``max_tokens``. Reasoning models
    (``OPENAI_REASONING_EFFORT`` set, e.g. gpt-6-luna): ``reasoning_effort`` +
    ``max_completion_tokens`` and no ``temperature``, which reasoning models reject.
    """
    effort = getattr(settings, "OPENAI_REASONING_EFFORT", "")
    kwargs = {"model": settings.OPENAI_MODEL, "messages": payload}
    if effort:
        kwargs["reasoning_effort"] = effort
        kwargs["max_completion_tokens"] = max(
            settings.OPENAI_MAX_TOKENS, REASONING_MIN_COMPLETION_TOKENS
        )
    else:
        kwargs["temperature"] = settings.OPENAI_TEMPERATURE
        kwargs["max_tokens"] = settings.OPENAI_MAX_TOKENS
    if stream:
        kwargs["stream"] = True
    return kwargs


def generate_reply(
    messages: list[dict],
    language: str,
    snippets: list[dict] | None = None,
    plain: bool = False,
) -> dict:
    """Return a full assistant reply.

    `messages` is an ordered list of {"role", "content"} dicts (user/assistant only).
    Returns {"content", "model", "tokens", "sources"} where ``sources`` are the grounding
    citations (empty list when ungrounded). ``snippets`` may be precomputed to avoid
    re-querying the catalog.
    """
    lang = _lang(language)
    if snippets is None:
        snippets = retrieve_snippets(messages, lang)
    sources = sources_from_snippets(snippets)

    if is_catalog_only():
        return {
            "content": catalog_only_reply(snippets, lang),
            "model": "catalog",
            "tokens": None,
            "sources": sources,
        }

    if is_mock_mode():
        return {"content": MOCK_REPLY[lang], "model": "mock", "tokens": None, "sources": sources}

    if llm_breaker_open():
        return _degraded_reply(snippets, lang, sources)

    payload = build_payload(messages, lang, snippets=snippets, plain=plain)
    try:
        response = _client().chat.completions.create(**_completion_kwargs(payload))
        choice = response.choices[0]
        usage = getattr(response, "usage", None)
        _record_llm_success()
        return {
            "content": choice.message.content or "",
            "model": settings.OPENAI_MODEL,
            "tokens": getattr(usage, "total_tokens", None) if usage else None,
            "sources": sources,
        }
    except Exception as exc:  # noqa: BLE001 — log the detail, answer from the catalog
        logger.exception("OpenAI request failed")
        _record_llm_failure(exc)
        return _degraded_reply(snippets, lang, sources)


def stream_reply(
    messages: list[dict],
    language: str,
    snippets: list[dict] | None = None,
    plain: bool = False,
) -> Iterator[str]:
    """Yield assistant reply text chunks (for Server-Sent Events).

    The final accumulated text is the assistant message persisted by the caller.
    ``snippets`` may be precomputed to avoid re-querying the catalog (the caller also
    surfaces them to the client as sources).
    """
    lang = _lang(language)

    if is_catalog_only():
        if snippets is None:
            snippets = retrieve_snippets(messages, lang)
        yield catalog_only_reply(snippets, lang)
        return

    if is_mock_mode():
        # Emit the canned reply word-by-word so the UI streaming path is exercised.
        for word in MOCK_REPLY[lang].split(" "):
            yield word + " "
        return

    if snippets is None:
        snippets = retrieve_snippets(messages, lang)
    if llm_breaker_open():
        yield FallbackChunk(fallback_reply(snippets, lang))
        return

    payload = build_payload(messages, lang, snippets=snippets, plain=plain)
    started = False
    try:
        stream = _client().chat.completions.create(**_completion_kwargs(payload, stream=True))
        for chunk in stream:
            delta = chunk.choices[0].delta
            if delta and delta.content:
                started = True
                yield delta.content
        _record_llm_success()
    except Exception as exc:  # noqa: BLE001
        logger.exception("OpenAI streaming request failed")
        _record_llm_failure(exc)
        text = fallback_reply(snippets, lang)
        yield FallbackChunk(("\n\n" + text) if started else text)
