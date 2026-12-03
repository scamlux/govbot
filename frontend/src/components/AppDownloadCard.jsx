import { useTranslation } from "react-i18next";

import app from "../config/app.json";
import { isIos, isStandalone } from "../utils/pwaInstall";
import Icon from "./Icon";

const { android } = app;

/** "2.0.0" → "2.0": the marketing version shown on the button. */
function shortVersion(version) {
  return version.split(".").slice(0, 2).join(".");
}

/**
 * "GovBot for Android" download card. Reads release metadata from `config/app.json`;
 * hidden when the page already runs as an installed app (standalone).
 */
export default function AppDownloadCard() {
  const { t } = useTranslation();
  if (isStandalone()) return null;

  const steps = ["app.step1", "app.step2", "app.step3"];

  return (
    <article className="ds-card app-card" aria-labelledby="app-card-title">
      <h2 id="app-card-title" className="app-card-title">{t("app.title")}</h2>
      <p className="ds-lead app-card-text">{t("app.text")}</p>
      <a
        className="ds-btn ds-btn--primary app-card-btn"
        href={android.url}
        download
        rel="noopener"
      >
        <Icon name="android" size={20} />
        {t("app.download", { version: shortVersion(android.version), size: Math.round(android.sizeMb) })}
      </a>
      <p className="ds-note">{t("app.requirements")}</p>
      <details className="app-card-details">
        <summary>{t("app.details")}</summary>
        <ol>
          {steps.map((key) => (
            <li key={key}>{t(key)}</li>
          ))}
        </ol>
        <p className="ds-note app-card-sha">
          {t("app.sha")} <code>{android.sha256}</code>
        </p>
      </details>
      {isIos() && <p className="ds-note">{t("app.ios")}</p>}
    </article>
  );
}
