import { fetch as streamingFetch } from "expo/fetch";

import type { Lang } from "../config";
import { ApiError, parseErrorResponse } from "./errors";
import { buildHeaders, buildUrl } from "./http";
import { refreshAccessToken } from "./refresh";
import { createSseParser, type StreamHandlers, type StreamResult } from "./sse";
import { tokenStore } from "./tokens";
import { REQUEST_TIMEOUT_MS } from "./transport";

/** Longest silence tolerated between two SSE chunks (the LLM may think, but not this long). */
export const STREAM_IDLE_MS = 60_000;

/**
 * DRF negotiates the renderer from `Accept` *before* authentication and has no SSE
 * renderer, so a bare `text/event-stream` is answered 406 for every turn (2.0.0 bug).
 * The `*\/*` fallback lets negotiation pass; the view sets the real content type itself.
 */
export const STREAM_ACCEPT = "text/event-stream, */*;q=0.8";

export interface StreamOptions extends StreamHandlers {
  plain?: boolean;
  /** Abort to implement the "stop" button. */
  signal?: AbortSignal;
}

export interface GuestTurn {
  role: "user" | "assistant";
  content: string;
}

type StreamResponse = Awaited<ReturnType<typeof streamingFetch>>;

/**
 * Open the stream. The connect deadline covers headers only; once the body starts the
 * caller's own signal still aborts it (stop button, screen unmount).
 */
async function post(
  path: string,
  body: unknown,
  access: string | null,
  signal?: AbortSignal,
): Promise<StreamResponse> {
  const controller = new AbortController();
  const forward = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener("abort", forward);
  let expired = false;
  const deadline = setTimeout(() => {
    expired = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);
  try {
    return await streamingFetch(buildUrl(path), {
      method: "POST",
      headers: { ...buildHeaders(access, true), Accept: STREAM_ACCEPT },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    if (expired) throw new ApiError(0, "timeout", "Request timed out");
    if (signal?.aborted || (error instanceof Error && error.name === "AbortError")) throw error;
    throw new ApiError(0, "network", "Network request failed");
  } finally {
    clearTimeout(deadline);
  }
}

function readWithIdleTimeout<T>(read: () => Promise<T>, idleMs: number): Promise<T> {
  let handle: ReturnType<typeof setTimeout> | null = null;
  const stalled = new Promise<never>((_, reject) => {
    handle = setTimeout(() => reject(new ApiError(0, "timeout", "Stream stalled")), idleMs);
  });
  return Promise.race([read(), stalled]).finally(() => {
    if (handle) clearTimeout(handle);
  });
}

async function consume(response: StreamResponse, handlers: StreamHandlers): Promise<StreamResult> {
  if (!response.ok) throw await parseErrorResponse(response);
  if (!response.body) throw new ApiError(response.status, "no_stream", "Response has no body");

  const parser = createSseParser(handlers);
  const decoder = new TextDecoder();
  const reader = response.body.getReader();
  try {
    for (;;) {
      const { value, done } = await readWithIdleTimeout(() => reader.read(), STREAM_IDLE_MS);
      if (done) break;
      parser.push(decoder.decode(value, { stream: true }));
    }
    parser.push(decoder.decode());
  } finally {
    reader.releaseLock();
  }
  const result = parser.end();
  // QA-12 — a body that closes before `done` is a dropped connection, not an answer. The
  // chat reducer keeps the partial text and shows the network error with Retry.
  if (!parser.completed) throw new ApiError(0, "interrupted", "Stream ended before the answer was complete");
  return result;
}

/** Signed-in streamed turn. Refreshes the access token once on 401, like the REST client. */
export async function streamMessage(
  conversationId: number,
  content: string,
  language: Lang,
  { plain = false, signal, ...handlers }: StreamOptions = {},
): Promise<StreamResult> {
  const path = `/conversations/${conversationId}/messages/stream/`;
  const body = { content, language, plain };

  let response = await post(path, body, tokenStore.getAccess(), signal);
  if (response.status === 401) {
    const fresh = await refreshAccessToken();
    response = await post(path, body, fresh, signal);
  }
  return consume(response, handlers);
}

/** Stateless guest turn (only when `/config/` reports `guest_chat`); history is client-held. */
export async function streamGuestMessage(
  content: string,
  language: Lang,
  { plain = false, signal, history = [], ...handlers }: StreamOptions & { history?: GuestTurn[] } = {},
): Promise<StreamResult> {
  const response = await post("/chat/guest/stream/", { content, language, plain, history }, null, signal);
  return consume(response, handlers);
}
