/**
 * Map a failed chat request to the notice the user sees.
 * `err.status` / `err.detail` come from the stream helpers in api/endpoints.js.
 * `noRetry` hides the Retry button (resending cannot succeed); `loginCta` adds a sign-in button.
 */
export function describeChatError(err, { t, isGuest }) {
  if (err?.status === 402) {
    return { content: err.detail || t("chat.planLimit"), noRetry: true };
  }
  if (err?.status === 429) {
    if (isGuest) return { content: t("chat.guestLimit"), noRetry: true, loginCta: true };
    return { content: t("chat.rateLimited") };
  }
  return { content: t("r6.errorBody") };
}
