import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { authApi } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import PasswordField from "../components/PasswordField";
import { SUPPORTED_LANGUAGES } from "../i18n";

/** Download my data / delete my account (F3). */
function DataSection() {
  const { t } = useTranslation();
  const { logout } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [exportError, setExportError] = useState("");
  const [busy, setBusy] = useState(false);

  const exportData = async () => {
    setExportError("");
    try {
      const { data } = await authApi.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "govbot-my-data.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setExportError(t("errors.exportFailed"));
    }
  };

  const deleteAccount = async () => {
    setBusy(true);
    setError("");
    try {
      await authApi.deleteAccount(password);
      logout({ revoke: false }); // tokens were revoked server-side
    } catch {
      setError(t("profile.deleteFailed"));
      setBusy(false);
    }
  };

  return (
    <section className="ds-card profile-card" aria-labelledby="privacy-title">
      <h2 id="privacy-title">{t("profile.privacy")}</h2>
      <p className="ds-note">{t("profile.privacyHint")}</p>
      <div className="profile-actions">
        <button type="button" className="ds-btn ds-btn--ghost" onClick={exportData}>
          <Icon name="download" size={18} />
          {t("profile.export")}
        </button>
        <button type="button" className="ds-btn ds-btn--ghost ds-btn--danger" onClick={() => setConfirming(true)}>
          {t("profile.deleteAccount")}
        </button>
      </div>
      {exportError && <p className="form-error" role="alert">{exportError}</p>}
      {confirming && (
        <Modal
          title={t("profile.deleteConfirmTitle")}
          onClose={() => setConfirming(false)}
          footer={
            <>
              <button type="button" className="ds-btn ds-btn--ghost" onClick={() => setConfirming(false)}>
                {t("common.cancel")}
              </button>
              <button
                type="button"
                className="ds-btn ds-btn--primary ds-btn--danger"
                disabled={!password || busy}
                onClick={deleteAccount}
              >
                {t("profile.deleteAccount")}
              </button>
            </>
          }
        >
          <p>{t("profile.deleteConfirmBody")}</p>
          <PasswordField
            label={t("auth.password")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
          {error && <p className="form-error" role="alert">{error}</p>}
        </Modal>
      )}
    </section>
  );
}

export default function Profile() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user, updateProfile, updatePreferredLanguage, logout } = useAuth();

  const [fullName, setFullName] = useState(user?.full_name || "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const saveName = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError("");
    try {
      const next = fullName.trim();
      if (next !== (user?.full_name || "")) await updateProfile({ full_name: next });
      setSaved(true);
    } catch {
      setError(t("errors.generic"));
    } finally {
      setSaving(false);
    }
  };

  // Language applies at once, locally and on the profile. No separate save step.
  const changeLanguage = (code) => {
    if (code === i18n.language) return;
    i18n.changeLanguage(code);
    updatePreferredLanguage?.(code);
  };

  const signOut = () => {
    logout();
    navigate("/", { replace: true });
  };

  return (
    <div className="page profile">
      <h1 className="ds-h2">{t("profile.title")}</h1>

      <section className="ds-card profile-card" aria-labelledby="account-title">
        <h2 id="account-title">{t("profile.account")}</h2>
        <form className="profile-form" onSubmit={saveName}>
          <label className="field">
            <span>{t("profile.email")}</span>
            <input className="ds-input" type="email" value={user?.email || ""} disabled />
          </label>
          <label className="field">
            <span>{t("profile.name")}</span>
            <input
              className="ds-input"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={t("profile.namePlaceholder")}
              maxLength={120}
            />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="profile-actions">
            <button type="submit" className="ds-btn ds-btn--primary" disabled={saving}>
              {saving ? t("common.loading") : t("profile.save")}
            </button>
            {saved && (
              <span className="save-ok">
                <Icon name="check" size={16} />
                {t("profile.saved")}
              </span>
            )}
          </div>
        </form>
      </section>

      <section className="ds-card profile-card" aria-labelledby="language-title">
        <h2 id="language-title">{t("profile.language")}</h2>
        <div className="seg" role="group" aria-labelledby="language-title">
          {SUPPORTED_LANGUAGES.map((l) => (
            <button
              type="button"
              key={l.code}
              className={i18n.language === l.code ? "seg-btn active" : "seg-btn"}
              aria-pressed={i18n.language === l.code}
              onClick={() => changeLanguage(l.code)}
            >
              {l.label}
            </button>
          ))}
        </div>
      </section>

      <DataSection />

      <div className="profile-signout">
        <button type="button" className="ds-btn ds-btn--ghost" onClick={signOut}>
          {t("nav.logout")}
        </button>
      </div>
    </div>
  );
}
