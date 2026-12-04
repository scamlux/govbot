// Turn an axios error from /auth/register/ or /auth/login/ into what the form shows.
// The backend localizes sign-up field errors itself (uz/ru/en, from preferred_language);
// everything else — network, throttling, a sleeping or failing server — is mapped here.

const FIELDS = ["email", "password", "full_name"];

function firstMessage(value) {
  if (Array.isArray(value)) return typeof value[0] === "string" ? value[0] : null;
  return typeof value === "string" ? value : null;
}

/**
 * @returns {{ fields: Record<string,string>, general: string|null }}
 */
export function describeAuthError(error, t, mode) {
  const response = error?.response;
  if (!response) return { fields: {}, general: t("auth.networkError") };

  const { status, data } = response;
  if (status === 429) return { fields: {}, general: t("auth.tooManyAttempts") };
  if (status >= 500) return { fields: {}, general: t("auth.serverError") };
  if (mode === "login" && (status === 400 || status === 401)) {
    return { fields: {}, general: t("auth.invalidCredentials") };
  }

  const fields = {};
  if (data && typeof data === "object") {
    for (const name of FIELDS) {
      const message = firstMessage(data[name]);
      if (message) fields[name] = message;
    }
  }
  const general =
    firstMessage(data?.non_field_errors) ||
    firstMessage(data?.detail) ||
    (Object.keys(fields).length ? null : t(mode === "login" ? "auth.loginFailed" : "auth.registerFailed"));
  return { fields, general };
}
