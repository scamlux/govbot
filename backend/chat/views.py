import json

from django.conf import settings
from django.db.models import Count
from django.http import Http404, StreamingHttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.exceptions import Throttled
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from billing import config as billing_config
from billing.limits import check_question_allowed, limit_response

from . import retrieval, safety, services
from .models import Conversation, Message, MessageFeedback
from .negotiation import StreamContentNegotiation
from .serializers import (
    ConversationDetailSerializer,
    ConversationListSerializer,
    CreateMessageSerializer,
    GuestMessageSerializer,
    MessageFeedbackSerializer,
    MessageSerializer,
)
from .throttles import (
    ChatBurstThrottle,
    ChatSustainedThrottle,
    GuestBurstThrottle,
    GuestGlobalThrottle,
    GuestRelatedThrottle,
    GuestSustainedThrottle,
)


def reply_language(content: str, requested: str) -> str:
    """A7 — answer in the question's language when detected confidently (if enabled)."""
    if getattr(settings, "CHAT_AUTODETECT_LANGUAGE", True):
        return safety.resolve_reply_language(content, requested)
    return requested

# A1 — localized text shown when a user hits the chat rate limit (429).
THROTTLE_MESSAGE = {
    "uz": "Juda ko'p so'rov yuborildi. Iltimos, biroz kutib, qayta urinib ko'ring.",
    "ru": "Слишком много запросов. Пожалуйста, подождите немного и попробуйте снова.",
    "en": "Too many requests. Please wait a moment and try again.",
}


class ConversationListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated]

    def get_serializer_class(self):
        return ConversationListSerializer

    def get_queryset(self):
        # Annotate the count in SQL rather than prefetching every message just to call
        # .count() per row (an N+1 COUNT). The list view never serializes message bodies.
        return (
            Conversation.objects.filter(user=self.request.user)
            .annotate(message_count=Count("messages"))
        )

    def perform_create(self, serializer):
        language = self.request.data.get("language", self.request.user.preferred_language)
        if language not in ("uz", "ru", "en"):
            language = "uz"
        serializer.save(user=self.request.user, language=language)


class ConversationDetailView(generics.RetrieveDestroyAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = ConversationDetailSerializer

    def get_queryset(self):
        # Prefetch the reverse OneToOne feedback too: MessageSerializer nests it, so without
        # this each message would trigger its own query (N+1) on conversation detail.
        return (
            Conversation.objects.filter(user=self.request.user)
            .prefetch_related("messages__feedback")
        )


def _get_conversation(user, pk) -> Conversation:
    return get_object_or_404(Conversation, pk=pk, user=user)


def _history_payload(conversation) -> list[dict]:
    """The newest ``HISTORY_LIMIT`` messages, oldest first (QA-07).

    The model only ever sees that many, so loading a long conversation in full on every
    turn was wasted work. Newest-first + slice + reverse keeps the latest user question
    last, which retrieval and language detection rely on.
    """
    recent = list(
        conversation.messages.order_by("-created_at", "-id").values("role", "content")[
            : services.HISTORY_LIMIT
        ]
    )
    recent.reverse()
    return [{"role": m["role"], "content": m["content"]} for m in recent]


class _ThrottledChatView(APIView):
    """Base for the chat message endpoints: auth + per-user rate limiting (A1).

    A burst (per-minute) and a sustained (per-day) throttle are applied together so a
    single account can neither hammer nor drain the OpenAI budget. On a 429 we replace
    DRF's English default with a message localized to the request language.
    """

    permission_classes = [IsAuthenticated]
    throttle_classes = [ChatBurstThrottle, ChatSustainedThrottle]

    def throttled(self, request, wait):
        language = request.data.get("language")
        if language not in THROTTLE_MESSAGE:
            language = "uz"
        raise Throttled(wait=wait, detail=THROTTLE_MESSAGE[language])


class MessageCreateView(_ThrottledChatView):
    """Persist a user message, call the AI, persist + return the assistant reply (JSON)."""

    def post(self, request, pk):
        conversation = _get_conversation(request.user, pk)
        serializer = CreateMessageSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        content = serializer.validated_data["content"]
        language = reply_language(
            content, serializer.validated_data.get("language") or conversation.language
        )
        plain = serializer.validated_data.get("plain", False)

        decision = check_question_allowed(request.user)
        if not decision.allowed:  # Stage 2 — plan limit, checked BEFORE anything is stored/sent to the LLM
            return limit_response(
                decision, serializer.validated_data.get("language") or conversation.language
            )

        user_msg = Message.objects.create(
            conversation=conversation, role=Message.USER, content=content
        )
        conversation.ensure_title(content)

        history = _history_payload(conversation)
        # B1 — retrieve grounding once, reuse for the prompt and for the response sources.
        snippets = services.retrieve_snippets(history, language)
        reply = services.generate_reply(history, language, snippets=snippets, plain=plain)
        sources = reply.get("sources") or []
        assistant_msg = Message.objects.create(
            conversation=conversation,
            role=Message.ASSISTANT,
            content=reply["content"],
            model=reply.get("model", ""),
            tokens=reply.get("tokens"),
            sources=sources or None,  # B3 — persist citations; None when ungrounded
        )
        conversation.save(update_fields=["updated_at"])

        return Response(
            {
                "user_message": MessageSerializer(user_msg).data,
                "assistant_message": MessageSerializer(assistant_msg).data,
                "sources": sources,
                "language": language,
                "degraded": bool(reply.get("degraded")),
            },
            status=status.HTTP_201_CREATED,
        )


class MessageStreamView(_ThrottledChatView):
    """Same as MessageCreateView but streams the assistant reply via Server-Sent Events.

    SSE protocol:
      event: meta     -> {"user_message_id": ...}
      data: {"delta": "..."}        (repeated)
      event: sources  -> {"sources": [{slug, title, source_url}]}   (B1, before done)
      event: status   -> {"degraded": true, "reason": "llm_unavailable"}  (only when the LLM
                         failed and the reply is the catalog fallback; before done)
      event: done     -> {"assistant_message_id": ..., "content": "..."}
    """

    content_negotiation_class = StreamContentNegotiation  # QA-02 — no 406 on SSE Accept

    def post(self, request, pk):
        conversation = _get_conversation(request.user, pk)
        serializer = CreateMessageSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        content = serializer.validated_data["content"]
        language = reply_language(
            content, serializer.validated_data.get("language") or conversation.language
        )
        plain = serializer.validated_data.get("plain", False)

        decision = check_question_allowed(request.user)
        if not decision.allowed:  # Stage 2 — plan limit, checked BEFORE anything is stored/sent to the LLM
            return limit_response(
                decision, serializer.validated_data.get("language") or conversation.language
            )

        user_msg = Message.objects.create(
            conversation=conversation, role=Message.USER, content=content
        )
        conversation.ensure_title(content)
        history = _history_payload(conversation)
        # B1 — retrieve grounding once, before streaming, so we can both ground the prompt
        # and emit the sources frame.
        snippets = services.retrieve_snippets(history, language)
        sources = services.sources_from_snippets(snippets)

        def save_reply(text: str, degraded: bool) -> Message:
            msg = Message.objects.create(
                conversation=conversation,
                role=Message.ASSISTANT,
                content=text,
                model=services.FALLBACK_MODEL if degraded else services.reply_model_label(),
                sources=sources or None,  # B3
            )
            conversation.save(update_fields=["updated_at"])
            return msg

        def event_stream():
            yield _sse("meta", {"user_message_id": user_msg.id, "language": language})
            parts: list[str] = []
            degraded = False
            assistant_msg = None
            try:
                for chunk in services.stream_reply(
                    history, language, snippets=snippets, plain=plain
                ):
                    degraded = degraded or isinstance(chunk, services.FallbackChunk)
                    parts.append(chunk)
                    yield _sse_data({"delta": chunk})
                assistant_msg = save_reply("".join(parts), degraded)
            finally:
                # QA-06 — Stop, a closed tab or a sleeping phone closes this generator at a
                # `yield`. Keep what was generated so the conversation never ends on two
                # user turns in a row. No `yield` here: the generator is being closed.
                if assistant_msg is None and parts:
                    save_reply("".join(parts), degraded)
            full = assistant_msg.content
            if sources:
                yield _sse("sources", {"sources": sources})
            if degraded:
                yield _sse("status", _DEGRADED_STATUS)
            yield _sse("done", {"assistant_message_id": assistant_msg.id, "content": full})

        response = StreamingHttpResponse(
            event_stream(), content_type="text/event-stream"
        )
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"
        return response


class MessageFeedbackView(APIView):
    """Upsert the current user's 👍/👎 rating of an assistant message (A2).

    Only the message's owner may rate it, and only assistant messages are rateable.
    Idempotent: re-posting updates the existing rating/reason.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        message = get_object_or_404(
            Message.objects.select_related("conversation"),
            pk=pk,
            conversation__user=request.user,
            role=Message.ASSISTANT,
        )
        serializer = MessageFeedbackSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        feedback, _created = MessageFeedback.objects.update_or_create(
            message=message,
            defaults={
                "rating": serializer.validated_data["rating"],
                "reason": serializer.validated_data.get("reason", ""),
            },
        )
        return Response(
            MessageFeedbackSerializer(feedback).data, status=status.HTTP_200_OK
        )


class RelatedQuestionsView(APIView):
    """Up to 3 catalog questions related to a message — shown after an assistant reply.

    ``GET /api/chat/related/?message=...&lang=uz&exclude=<slug>``. Reuses the Scenario
    retrieval (vector with a keyword fallback, no external key required) and returns
    ``{"related_questions": [{slug, title}, ...]}`` localized to the requested language, with
    the just-asked question excluded. Keyless: it degrades to keyword overlap in mock mode.
    """

    permission_classes = [IsAuthenticated]

    def get_permissions(self):
        # B1 — guests get related questions too, but only while guest chat is enabled.
        if getattr(settings, "GUEST_CHAT_ENABLED", False):
            return [AllowAny()]
        return super().get_permissions()

    def get_throttles(self):
        # Anonymous callers get their own (looser) per-IP bucket so related chips never eat
        # the chat allowance; signed-in users are unthrottled here.
        if not self.request.user or not self.request.user.is_authenticated:
            return [GuestRelatedThrottle()]
        return []

    def get(self, request):
        message = request.query_params.get("message", "")
        language = request.query_params.get("lang", "")
        if language not in ("uz", "ru", "en"):
            language = "uz"
        exclude_slug = request.query_params.get("exclude") or None
        questions = retrieval.related_questions(
            message, language, exclude_slug=exclude_slug
        )
        return Response({"related_questions": questions})


class GuestMessageStreamView(APIView):
    """B1 — anonymous, stateless chat turn streamed via SSE (feature-flagged).

    ``POST /api/chat/guest/stream/`` with ``{content, language, plain?, history: [...]}``.
    Nothing is stored server-side: the client keeps the thread. Throttled per IP
    (``GUEST_THROTTLE_*``) and refused with 404 unless ``GUEST_CHAT_ENABLED`` is on, so the
    endpoint does not exist from the outside until an operator opts in.
    """

    permission_classes = [AllowAny]
    authentication_classes = []
    content_negotiation_class = StreamContentNegotiation  # QA-02 — no 406 on SSE Accept
    # Order matters: the shared global counter is checked LAST and only charged when the
    # per-IP limits passed (see check_throttles), so one abusive IP cannot burn the whole
    # guests' daily budget with requests that were already refused.
    throttle_classes = [GuestBurstThrottle, GuestSustainedThrottle, GuestGlobalThrottle]

    def check_throttles(self, request):
        for throttle in self.get_throttles():
            if not throttle.allow_request(request, self):
                self.throttled(request, throttle.wait())

    def initial(self, request, *args, **kwargs):
        if not getattr(settings, "GUEST_CHAT_ENABLED", False):
            raise Http404
        super().initial(request, *args, **kwargs)

    def throttled(self, request, wait):
        language = request.data.get("language")
        if language not in THROTTLE_MESSAGE:
            language = "uz"
        raise Throttled(wait=wait, detail=THROTTLE_MESSAGE[language])

    def post(self, request):
        serializer = GuestMessageSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        content = serializer.validated_data["content"]
        language = reply_language(content, serializer.validated_data.get("language") or "uz")
        plain = serializer.validated_data.get("plain", False)
        history = list(serializer.validated_data.get("history") or [])
        history.append({"role": "user", "content": content})

        snippets = services.retrieve_snippets(history, language)
        sources = services.sources_from_snippets(snippets)

        def event_stream():
            yield _sse("meta", {"guest": True, "language": language})
            parts: list[str] = []
            degraded = False
            for chunk in services.stream_reply(
                history, language, snippets=snippets, plain=plain
            ):
                degraded = degraded or isinstance(chunk, services.FallbackChunk)
                parts.append(chunk)
                yield _sse_data({"delta": chunk})
            if sources:
                yield _sse("sources", {"sources": sources})
            if degraded:
                yield _sse("status", _DEGRADED_STATUS)
            yield _sse("done", {"assistant_message_id": None, "content": "".join(parts)})

        response = StreamingHttpResponse(event_stream(), content_type="text/event-stream")
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"
        return response


class PublicConfigView(APIView):
    """``GET /api/config/`` — feature flags the SPA needs before rendering.

    Only booleans/labels that are safe to expose; never keys or limits.
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        return Response(
            {
                "guest_chat": bool(getattr(settings, "GUEST_CHAT_ENABLED", False)),
                "chat_mode": getattr(settings, "CHAT_MODE", "ai"),
                "ai_mode": _ai_mode(),
                "telegram_bot": bool(getattr(settings, "TELEGRAM_BOT_TOKEN", "")),
                "billing_enabled": billing_config.billing_enabled(),
            }
        )


class LlmHealthView(APIView):
    """``GET /api/health/llm/`` — public, secret-free LLM status for monitoring.

    ``{"llm_ok": bool, "last_error": "<exception class>" | null, "breaker_open": bool}``.
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        return Response(services.llm_status())


_DEGRADED_STATUS = {"degraded": True, "reason": services.DEGRADED_REASON}


def _ai_mode() -> str:
    if services.is_catalog_only():
        return "catalog_only"
    if services.is_mock_mode():
        return "mock"
    return "degraded" if services.llm_breaker_open() else "live"


def _sse_data(payload: dict) -> str:
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _sse(event: str, payload: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"
