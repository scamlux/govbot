import { useTranslation } from "react-i18next";

/**
 * C6 / R2 — official contact lines. Numbers verified against
 * https://my.gov.uz/ru/for-foreigners (SOS 112, tourist helpline 1173,
 * my.gov.uz support 1242) — re-check that page if they ever change.
 */
export const OFFICIAL_LINES = [
  { key: "emergency", number: "112" },
  { key: "tourist", number: "1173" },
  { key: "portal", number: "1242" },
];

export const PORTAL_URL = "https://my.gov.uz";

/** The "for foreigners" page exists in uz / ru / en (checked 2026-12); follow the UI language. */
export function foreignersUrl(language) {
  const lang = ["uz", "ru", "en"].includes(language) ? language : "ru";
  return `${PORTAL_URL}/${lang}/for-foreigners`;
}

/** Portal + foreigners links; shared by the footer and the full help block. */
export function HelpLinks() {
  const { t, i18n } = useTranslation();
  return (
    <ul className="help-links">
      <li>
        <a href={PORTAL_URL} target="_blank" rel="noopener noreferrer">
          {t("help.portalLink")}&nbsp;↗
        </a>
      </li>
      <li>
        <a href={foreignersUrl(i18n.language)} target="_blank" rel="noopener noreferrer">
          {t("help.foreignersLink")}&nbsp;↗
        </a>
      </li>
    </ul>
  );
}

export default function HelpContacts({ compact = false, intro }) {
  const { t } = useTranslation();
  return (
    <div className={compact ? "help-contacts compact" : "help-contacts"}>
      {intro && <p className="help-intro">{intro}</p>}
      <ul className="help-lines">
        {OFFICIAL_LINES.map((line) => (
          <li key={line.key}>
            <a href={`tel:${line.number}`} className="help-line">
              <span className="help-number">{line.number}</span>
              <span className="help-label">{t(`help.${line.key}`)}</span>
            </a>
          </li>
        ))}
      </ul>
      {!compact && <HelpLinks />}
    </div>
  );
}
