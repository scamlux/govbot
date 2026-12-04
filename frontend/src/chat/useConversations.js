import { useCallback, useEffect, useRef, useState } from "react";

import { chatApi } from "../api/endpoints";

/**
 * Conversation list + the active conversation's messages (signed-in mode).
 * Guests have no server-side conversations, but still use `messages` as their local thread.
 */
export function useConversations({ isGuest, language, scrollToBottom }) {
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingConv, setLoadingConv] = useState(false);

  // Mirrors activeId so an in-flight stream can tell if the user switched away.
  const activeIdRef = useRef(null);
  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);
  // Id of a conversation we just created locally (first message of a new chat).
  // The load effect must NOT refetch it — the server row is still empty at that
  // moment, so fetching would overwrite the optimistic user message with [].
  const justCreatedRef = useRef(null);

  const refreshConversations = useCallback(() => {
    if (isGuest) return;
    chatApi.conversations().then(({ data }) => setConversations(data)).catch(() => {});
  }, [isGuest]);

  // Load the list on mount (signed-in only).
  useEffect(() => {
    if (isGuest) return;
    chatApi
      .conversations()
      .then(({ data }) => setConversations(data))
      .catch(() => setConversations([]));
  }, [isGuest]);

  // Load messages when the active conversation changes.
  useEffect(() => {
    if (isGuest) return;
    if (!activeId) {
      setMessages([]);
      return;
    }
    if (justCreatedRef.current === activeId) {
      justCreatedRef.current = null;
      return;
    }
    let active = true;
    setLoadingConv(true);
    chatApi
      .conversation(activeId)
      .then(({ data }) => {
        if (!active) return;
        setMessages(data.messages);
        scrollToBottom();
      })
      .catch(() => active && setMessages([]))
      .finally(() => active && setLoadingConv(false));
    return () => {
      active = false;
    };
  }, [activeId, scrollToBottom, isGuest]);

  const ensureConversation = useCallback(async () => {
    if (activeId) return activeId;
    const { data } = await chatApi.createConversation(language);
    justCreatedRef.current = data.id;
    setActiveId(data.id);
    setConversations((prev) => [data, ...prev]);
    return data.id;
  }, [activeId, language]);

  const removeConversation = useCallback(async (id) => {
    await chatApi.deleteConversation(id).catch(() => {});
    setConversations((prev) => prev.filter((c) => c.id !== id));
  }, []);

  // A2 — rate an assistant reply; optimistically reflect it in local message state.
  const submitFeedback = useCallback(async (messageId, rating, reason) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, feedback: { rating, reason: reason || "" } } : m))
    );
    try {
      await chatApi.feedback(messageId, rating, reason || "");
    } catch {
      /* keep optimistic state; a transient failure shouldn't nag the user */
    }
  }, []);

  return {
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
  };
}
