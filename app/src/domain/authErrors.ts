import { isApiError } from "../api/errors";

export type AuthMode = "login" | "register";
export type AuthField = "email" | "password" | "full_name";

/**
 * What the sign-in sheet shows for a failed request: the backend's own localized
 * per-field sentences (sign-up), plus either an i18n key or a server sentence for
 * the line under the form. Mirrors the web's `describeAuthError`.
 */
export interface AuthErrorView {
  fields: Partial<Record<AuthField, string>>;
  /** i18n key for the general line (network, throttling, server, generic). */
  generalKey: string | null;
  /** Server-provided general sentence (`detail` / `non_field_errors`), already localized. */
  generalText: string | null;
}

const FIELDS: readonly AuthField[] = ["email", "password", "full_name"];

function firstMessage(value: unknown): string | null {
  if (Array.isArray(value)) return typeof value[0] === "string" ? value[0] : null;
  return typeof value === "string" ? value : null;
}

const general = (generalKey: string | null, generalText: string | null = null): AuthErrorView => ({
  fields: {},
  generalKey,
  generalText,
});

export function describeAuthError(error: unknown, mode: AuthMode): AuthErrorView {
  if (!isApiError(error)) return general(mode === "login" ? "auth.loginFailed" : "auth.registerFailed");
  if (error.isNetwork) return general("auth.networkError");
  if (error.status === 429) return general("auth.tooManyAttempts");
  if (error.status >= 500) return general("auth.serverError");
  if (mode === "login" && (error.status === 400 || error.status === 401)) return general("auth.invalidCredentials");

  const body = error.body && typeof error.body === "object" && !Array.isArray(error.body)
    ? (error.body as Record<string, unknown>)
    : {};
  const fields: AuthErrorView["fields"] = {};
  for (const name of FIELDS) {
    const message = firstMessage(body[name]);
    if (message) fields[name] = message;
  }
  const serverText = firstMessage(body.non_field_errors) ?? firstMessage(body.detail);
  if (serverText) return { fields, generalKey: null, generalText: serverText };
  if (Object.keys(fields).length > 0) return { fields, generalKey: null, generalText: null };
  return general(mode === "login" ? "auth.loginFailed" : "auth.registerFailed");
}

/** One-line variant for callers that show a single message. */
export function authErrorKey(error: unknown, mode: AuthMode): string {
  const view = describeAuthError(error, mode);
  return view.generalKey ?? (mode === "login" ? "auth.loginFailed" : "auth.registerFailed");
}
