import { useState } from "react";
import { Link, useNavigate, useLocation, Navigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { useAuth } from "../auth/AuthContext";
import { describeAuthError } from "../auth/authErrors";
import Icon from "../components/Icon";
import PasswordField from "../components/PasswordField";
import { peekPendingQuestion } from "../utils/pendingQuestion";

export default function Register() {
  const { t, i18n } = useTranslation();
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  const from = location.state?.from?.pathname || "/chat";
  const prefill = location.state?.prefill;
  const hasPending = Boolean(prefill || peekPendingQuestion());

  // Editing a field clears its stale error.
  const edit = (setter, name) => (e) => {
    setter(e.target.value);
    if (fieldErrors[name]) setFieldErrors(({ [name]: _gone, ...rest }) => rest);
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (busy) return; // a double tap must not send the form twice
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      await register({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        language: i18n.language,
      });
      navigate(from, { replace: true, state: prefill ? { prefill } : undefined });
    } catch (err) {
      // Field errors come back localized from the API ({ email: [...], password: [...] });
      // network / throttling / server failures are mapped to our own copy.
      const { fields, general } = describeAuthError(err, t, "register");
      setFieldErrors(fields);
      setError(general);
      setBusy(false);
    }
  };

  if (user) return <Navigate to={from} replace state={prefill ? { prefill } : undefined} />;

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-mark" aria-hidden="true" />
        <h1>{t("auth.registerTitle")}</h1>
        {hasPending && (
          <p className="notice notice-info login-notice" role="status">
            <Icon name="info" size={20} className="notice-icon" />
            <span>{t("r6.carriedQuestion")}</span>
          </p>
        )}
        <p className="login-sub">{t("auth.registerSubtitle")}</p>

        <form className="auth-form" onSubmit={onSubmit}>
          <label className="field">
            <span>{t("auth.fullName")}</span>
            <input
              type="text"
              autoComplete="name"
              maxLength={255}
              value={fullName}
              onChange={edit(setFullName, "full_name")}
              placeholder={t("auth.fullNamePlaceholder")}
              aria-invalid={fieldErrors.full_name ? true : undefined}
            />
            {fieldErrors.full_name && (
              <small className="field-error" role="alert">{fieldErrors.full_name}</small>
            )}
          </label>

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
              maxLength={254}
              value={email}
              onChange={edit(setEmail, "email")}
              placeholder="you@example.com"
              aria-invalid={fieldErrors.email ? true : undefined}
            />
            {fieldErrors.email && (
              <small className="field-error" role="alert">{fieldErrors.email}</small>
            )}
          </label>

          <PasswordField
            label={t("auth.password")}
            hint={t("auth.passwordHint")}
            autoComplete="new-password"
            minLength={8}
            value={password}
            onChange={edit(setPassword, "password")}
            error={fieldErrors.password}
          />

          {error && <p className="form-error" role="alert">{error}</p>}

          <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy}>
            {busy ? t("auth.signingUp") : t("auth.registerButton")}
          </button>
        </form>

        <p className="auth-switch">
          {t("auth.haveAccount")}{" "}
          <Link to="/login" state={location.state}>{t("auth.loginLink")}</Link>
        </p>
      </div>
    </div>
  );
}
