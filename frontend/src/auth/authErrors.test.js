import { describe, expect, it } from "vitest";

import { describeAuthError } from "./authErrors";

const t = (key) => key;
const httpError = (status, data) => ({ response: { status, data } });

describe("describeAuthError", () => {
  it("shows every localized field error from the API", () => {
    const out = describeAuthError(
      httpError(400, { email: ["Аккаунт уже есть."], password: ["Слишком короткий."] }),
      t,
      "register"
    );
    expect(out.fields).toEqual({ email: "Аккаунт уже есть.", password: "Слишком короткий." });
    expect(out.general).toBeNull();
  });

  it("maps network, throttling and server failures to our own copy", () => {
    expect(describeAuthError(new Error("Network Error"), t, "register").general).toBe("auth.networkError");
    expect(describeAuthError(httpError(429, {}), t, "register").general).toBe("auth.tooManyAttempts");
    expect(describeAuthError(httpError(504, "<html>"), t, "register").general).toBe("auth.serverError");
  });

  it("falls back to the generic message for an unknown 400", () => {
    expect(describeAuthError(httpError(400, { other: ["x"] }), t, "register").general).toBe(
      "auth.registerFailed"
    );
  });

  it("treats a rejected sign-in as wrong credentials", () => {
    expect(describeAuthError(httpError(401, {}), t, "login").general).toBe("auth.invalidCredentials");
    expect(describeAuthError(httpError(400, {}), t, "login").general).toBe("auth.invalidCredentials");
  });
});
