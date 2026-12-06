import { useEffect, useRef, useState, useCallback } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { streamMessage, streamGuestMessage, fetchRelated } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { describeChatError } from "../chat/chatErrors";
import ChatHeader from "../chat/ChatHeader";
import Composer from "../chat/Composer";
import ConversationList from "../chat/ConversationList";
import MessageList from "../chat/MessageList";
import { DegradedBanner, GuestLine } from "../chat/Notices";
import { useConversations } from "../chat/useConversations";
import { useConfig } from "../config/ConfigContext";
import { useConfirm } from "../components/ConfirmDialog";
import { useSpeechInput } from "../hooks/useSpeechInput";
import { hapticTap } from "../native/bridge";
import { exportConversationMarkdown } from "../utils/exportConversation";
import { takePendingQuestion } from "../utils/pendingQuestion";
import { readPlain } from "../utils/plainLanguage";

// S3 — mirror the server-side cap (CHAT_MAX_MESSAGE_CHARS) as a client hint.
const MAX_CHARS = 4000;
// B1 — how many prior turns a guest sends with each question (server caps at 10 too).
const GUEST_HISTORY = 10;
// Guests see the "save your history" card once they asked this many questions.
const GUEST_SAVE_CARD_AFTER = 3;
const INPUT_MAX_HEIGHT = 160;

/**
 * The chat page. Two modes share one UI:
 *  - signed in: conversations are persisted and listed in the sidebar;
 *  - guest (B1, only when the backend enables it): a single local thread, nothing stored.
 */
export default function Chat({ guest = false, embedded = false }) {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const confirm = useConfirm();
  const { user } = useAuth();
  const { ai_mode: aiMode } = useConfig();
  // Label for freshly streamed replies (persisted ones carry `model` from the API).
  const liveModel = aiMode === "mock" ? "mock" : aiMode === "catalog_only" ? "catalog" : undefined;
  // The embedded widget (D2) is always a guest: a third-party page must never drive a
  // signed-in session, even if the visitor is logged in on the GovBot site.
  const isGuest = guest && (embedded || !user);

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [streamingText, setStreamingText] = useState(null);
  const [streamingSources, setStreamingSources] = useState([]);
  // R5 — related-question chips shown under the last assistant reply.
  const [relatedQuestions, setRelatedQuestions] = useState([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Set when a streamed reply is flagged as a fallback (LLM unavailable); cleared by the
  // next live reply.
  const [degradedSeen, setDegradedSeen] = useState(false);

  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const prefillConsumed = useRef(false);
  // R5 — lets the user stop a reply mid-stream.
  const abortRef = useRef(null);
  const autoGrowInput = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, INPUT_MAX_HEIGHT)}px`;
  }, []);

  const resetInputHeight = useCallback(() => {
    if (inputRef.current) inputRef.current.style.height = "auto";
  }, []);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }, []);

  const {
    conversations,
    activeId,
    setActiveId,
    activeIdRef,
    messages,
    setMessages,
    loadingConv,
    refreshConversations,
    ensureConversation,
    removeConversation,
    submitFeedback,
  } = useConversations({ isGuest, language: i18n.language, scrollToBottom });

  // Abort any in-flight stream when leaving the page.
  useEffect(() => () => abortRef.current?.abort(), []);

  // QA-14 — Escape closes the conversations drawer, like any other overlay.
  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setSidebarOpen(false);
      document.querySelector(".chat-sidebar-toggle")?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sidebarOpen]);

  // QA-11 — the in-flight reply belongs to the chat being left; its bubble must go with it,
  // or the typing indicator stays forever on the new screen. Only one send runs at a time.
  const clearStreaming = useCallback(() => {
    setStreamingText(null);
    setStreamingSources([]);
  }, []);

  const startNewChat = useCallback(() => {
    abortRef.current?.abort();
    clearStreaming();
    setActiveId(null);
    setMessages([]);
    setInput("");
    setRelatedQuestions([]);
    resetInputHeight();
    setSidebarOpen(false);
  }, [resetInputHeight, clearStreaming]);

  const openConversation = useCallback(
    (id) => {
      clearStreaming();
      setActiveId(id);
      setRelatedQuestions([]);
      setSidebarOpen(false);
    },
    [clearStreaming]
  );

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const send = useCallback(
    async (text, baseMessages) => {
      const content = text.trim();
      if (!content || sending) return;
      hapticTap();
      setSending(true);
      setInput("");
      resetInputHeight();
      inputRef.current?.focus();

      const optimistic = {
        id: `tmp-${Date.now()}`,
        role: "user",
        content,
        created_at: new Date().toISOString(),
      };
      const priorMessages = baseMessages ?? messages;
      setMessages((prev) => [...prev, optimistic]);
      setStreamingText("");
      setStreamingSources([]);
      setRelatedQuestions([]);
      scrollToBottom();

      const controller = new AbortController();
      abortRef.current = controller;
      let convId = isGuest ? "guest" : undefined;
      let partial = "";
      const callbacks = {
        signal: controller.signal,
        // Read per send: the ReadingMenu may have changed it since the last question.
        plain: readPlain(),
        onDelta: (delta) => {
          if (activeIdRef.current !== convId && !isGuest) return;
          partial += delta;
          setStreamingText((prev) => (prev ?? "") + delta);
          scrollToBottom();
        },
        onSources: (srcs) => {
          if (activeIdRef.current !== convId && !isGuest) return;
          setStreamingSources(srcs); // B2
        },
        onStatus: (status) => {
          if (status?.degraded) setDegradedSeen(true);
        },
      };

      const commitAssistant = (msg) =>
        setMessages((prev) => [
          ...prev,
          { created_at: new Date().toISOString(), role: "assistant", ...msg },
        ]);

      try {
        let result;
        if (isGuest) {
          const history = priorMessages
            .filter((m) => m.role === "user" || m.role === "assistant")
            .slice(-GUEST_HISTORY)
            .map((m) => ({ role: m.role, content: m.content }));
          result = await streamGuestMessage(content, i18n.language, { ...callbacks, history });
        } else {
          convId = await ensureConversation();
          result = await streamMessage(convId, content, i18n.language, callbacks);
        }
        // A live reply ends the "AI unavailable" banner; a fallback reply keeps it.
        setDegradedSeen(Boolean(result.degraded));
        if (isGuest || activeIdRef.current === convId) {
          commitAssistant({
            id: result.assistantMessageId ?? `a-${Date.now()}`,
            content: result.content,
            sources: result.sources || [],
            language: result.language,
            model: result.degraded ? "fallback" : liveModel,
            kind: result.degraded ? "degraded" : undefined,
          });
          setStreamingText(null);
          setStreamingSources([]);
          // A degraded (catalog-fallback) reply already lists catalog links; extra
          // "related questions" chips under a failure notice would only add noise.
          if (!result.degraded) {
            fetchRelated(content, result.language || i18n.language)
              .then((qs) => {
                if (isGuest || activeIdRef.current === convId) setRelatedQuestions(qs);
              })
              .catch(() => setRelatedQuestions([]));
          }
        }
        refreshConversations();
      } catch (err) {
        if (isGuest || activeIdRef.current === convId) {
          if (err?.name === "AbortError") {
            // Keep what was streamed so far, clearly marked as stopped.
            commitAssistant({
              id: `stopped-${Date.now()}`,
              content: partial ? `${partial}\n\n_${t("chat.stopped")}_` : `_${t("chat.stopped")}_`,
            });
          } else {
            // QA-12 — keep what arrived before the connection dropped, then the error with
            // its Retry, instead of passing a cut-off reply off as a complete answer.
            const kept = err?.partial || partial;
            if (kept) {
              commitAssistant({
                id: `partial-${Date.now()}`,
                content: `${kept}\n\n_${t("chat.stopped")}_`,
              });
            }
            commitAssistant({
              id: `err-${Date.now()}`,
              kind: "error",
              ...describeChatError(err, { t, isGuest }),
            });
          }
          setStreamingText(null);
          setStreamingSources([]);
        }
        // A persisted conversation may have stored the partial reply; refresh the list.
        refreshConversations();
      } finally {
        abortRef.current = null;
        setSending(false);
        scrollToBottom();
        if (isGuest || activeIdRef.current === convId) inputRef.current?.focus();
      }
    },
    [
      sending,
      messages,
      isGuest,
      ensureConversation,
      i18n.language,
      refreshConversations,
      scrollToBottom,
      resetInputHeight,
      t,
      liveModel,
    ]
  );

  // Resend the last user question, replacing a failed / fallback reply.
  const retryLast = useCallback(() => {
    if (sending) return;
    let idx = -1;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === "user") {
        idx = i;
        break;
      }
    }
    if (idx < 0) return;
    const base = messages.slice(0, idx);
    setMessages(base);
    send(messages[idx].content, base);
  }, [messages, send, sending]);

  // Pre-fill from "Ask AI about this" (scenario detail / search palette) — runs once.
  useEffect(() => {
    if (prefillConsumed.current) return;
    // Router state first, then a question saved before a login detour.
    const saved = takePendingQuestion();
    const prefill = location.state?.prefill || saved;
    if (prefill) {
      prefillConsumed.current = true;
      setInput(prefill);
      requestAnimationFrame(autoGrowInput);
      inputRef.current?.focus();
    }
  }, [location.state, autoGrowInput]);

  const deleteConversation = useCallback(
    async (id) => {
      if (!(await confirm({ message: t("chat.deleteConfirm"), danger: true }))) return;
      await removeConversation(id);
      if (id === activeId) startNewChat();
    },
    [activeId, startNewChat, t, confirm, removeConversation]
  );

  // D2 — dictation into the input box (mic hidden when unsupported).
  const voice = useSpeechInput({
    lang: i18n.language,
    onResult: (text) => {
      setInput((prev) => (prev ? `${prev} ${text}` : text));
      requestAnimationFrame(autoGrowInput);
    },
  });

  // D3 — download the active conversation as Markdown (incl. sources).
  const activeConversation = conversations.find((c) => c.id === activeId);
  const exportConversation = useCallback(() => {
    exportConversationMarkdown({
      title: activeConversation?.title || t("chat.newChat"),
      messages,
      sourcesLabel: t("chat.sources"),
      youLabel: t("r6.exportYou"),
      botLabel: t("r6.exportBot"),
    });
  }, [activeConversation, messages, t]);

  const activeTitle = isGuest
    ? t("chat.guestTitle")
    : activeConversation?.title || t("chat.newChat");
  const answerCount = messages.filter((m) => m.role === "assistant" && !m.kind).length;
  const questionCount = messages.filter((m) => m.role === "user").length;

  return (
    <div
      className={[
        "chat-layout",
        isGuest && "chat-layout-guest",
        embedded && "chat-layout-embedded",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="chat-shell">
        {!isGuest && sidebarOpen && (
          <div className="chat-sidebar-backdrop" onClick={() => setSidebarOpen(false)} />
        )}
        {!isGuest && (
          <ConversationList
            conversations={conversations}
            activeId={activeId}
            open={sidebarOpen}
            onNew={startNewChat}
            onOpen={openConversation}
            onDelete={deleteConversation}
          />
        )}

        <section className="chat-main" aria-labelledby="chat-heading">
          <h1 id="chat-heading" className="visually-hidden">
            {activeTitle}
          </h1>
          <ChatHeader
            title={activeTitle}
            isGuest={isGuest}
            sidebarOpen={sidebarOpen}
            canExport={messages.length > 0 && !sending}
            canDelete={!isGuest && Boolean(activeId)}
            onOpenSidebar={() => setSidebarOpen(true)}
            onNew={startNewChat}
            onExport={exportConversation}
            onDelete={() => deleteConversation(activeId)}
          />

          {(aiMode === "degraded" || degradedSeen) && <DegradedBanner />}

          <MessageList
            scrollRef={scrollRef}
            messages={messages}
            loading={loadingConv}
            sending={sending}
            streamingText={streamingText}
            streamingSources={streamingSources}
            relatedQuestions={relatedQuestions}
            relatedEnabled={answerCount === 1}
            showGuestSaveCard={isGuest && !embedded && questionCount >= GUEST_SAVE_CARD_AFTER}
            onSend={send}
            onFeedback={submitFeedback}
            onRetry={retryLast}
          />

          {isGuest && !embedded && <GuestLine />}

          <Composer
            input={input}
            inputRef={inputRef}
            maxChars={MAX_CHARS}
            sending={sending}
            voice={voice}
            onChange={(value) => {
              setInput(value);
              autoGrowInput();
            }}
            onSubmit={() => send(input)}
            onStop={stop}
          />
        </section>
      </div>
    </div>
  );
}
