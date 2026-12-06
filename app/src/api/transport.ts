import { ApiError } from "./errors";

/** A Render cold start is 30-60 s; waiting longer than this just hangs the screen. */
export const REQUEST_TIMEOUT_MS = 20_000;

export interface TimedSignal {
  signal: AbortSignal | undefined;
  /** True once the deadline fired (as opposed to the caller's own abort). */
  timedOut: () => boolean;
  clear: () => void;
}

/** Combine the caller's signal with a deadline so a dead server never hangs a screen. */
export function withTimeout(signal: AbortSignal | undefined, timeoutMs: number): TimedSignal {
  if (timeoutMs <= 0) return { signal, timedOut: () => false, clear: () => undefined };
  const controller = new AbortController();
  let expired = false;
  const onAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener("abort", onAbort);
  const handle = setTimeout(() => {
    expired = true;
    controller.abort();
  }, timeoutMs);
  return {
    signal: controller.signal,
    timedOut: () => expired,
    clear: () => {
      clearTimeout(handle);
      signal?.removeEventListener("abort", onAbort);
    },
  };
}

/** `fetch` that maps transport failures and deadlines to `ApiError(0)`; a caller abort is rethrown. */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const timed = withTimeout(init.signal ?? undefined, timeoutMs);
  try {
    return await fetch(url, { ...init, signal: timed.signal });
  } catch (error) {
    if (timed.timedOut()) throw new ApiError(0, "timeout", "Request timed out");
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new ApiError(0, "network", "Network request failed");
  } finally {
    timed.clear();
  }
}

/** Parse a 2xx body; an HTML interstitial from the proxy is reported, not thrown as SyntaxError. */
export function parseJsonBody<T>(status: number, text: string): T {
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError(status, "bad_body", "Unexpected response body");
  }
}
