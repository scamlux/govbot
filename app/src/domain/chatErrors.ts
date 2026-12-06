import { isApiError } from "../api/errors";

/**
 * The line shown in the chat when a turn fails. Server text is trusted only where the
 * backend localizes it (429 throttle); everything else maps to our own strings so a
 * Render/Vercel interstitial or a bare "Not found." never reaches uz/ru users.
 */
export function chatErrorMessage(error: unknown, t: (key: string) => string): string {
  if (!isApiError(error)) return t("m.common.error");
  if (error.isNetwork) return t("m.chat.networkError");
  if (error.status === 429) return error.detail || t("m.states.errorBody");
  if (error.status >= 500 || error.code === "bad_body" || error.code === "no_stream") return t("m.states.errorBody");
  if (error.status === 404) return t("m.chat.signInPrompt");
  return t("m.common.error");
}
