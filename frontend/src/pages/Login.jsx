import { useState } from "react";
import { Link, useNavigate, useLocation, Navigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { useAuth } from "../auth/AuthContext";
import { describeAuthError } from "../auth/authErrors";
import Icon from "../components/Icon";
import PasswordField from "../components/PasswordField";
import { peekPendingQuestion } from "../utils/pendingQuestion";

export default function Login() {
  const { t } = useTranslation();
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const from = location.state?.from?.pathname || "/chat";
  const prefill = location.state?.prefill;
  const hasPending = Boolean(prefill || peekPendingQuestion());

  const onSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true, state: prefill ? { prefill } : undefined });
    } catch (err) {
      setError(describeAuthError(err, t, "login").general);
      setBusy(false);
    }
  };

  if (user) return <Navigate to={from} replace state={prefill ? { prefill } : undefined} />;

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-mark" aria-hidden="true" />
        <h1>{t("auth.loginTitle")}</h1>
        {hasPending && (
          <p className="notice notice-info login-notice" role="status">
            <Icon name="info" size={20} className="notice-icon" />
            <span>{t("r6.carriedQuestion")}</span>
          </p>
        )}
        <p className="login-sub">{t("auth.loginSubtitle")}</p>

        <form className="auth-form" onSubmit={onSubmit}>
          <label className="field">
            <span>{t("auth.email")}</span>
            <input
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              inputMode="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </label>

          <PasswordField
            label={t("auth.password")}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          {error && <p className="form-error" role="alert">{error}</p>}

          <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy}>
            {busy ? t("auth.signingIn") : t("auth.loginButton")}
          </button>
        </form>

        <p className="auth-switch">
          {t("auth.noAccount")}{" "}
          <Link to="/register" state={location.state}>{t("auth.registerLink")}</Link>
        </p>
      </div>
    </div>
  );
}
