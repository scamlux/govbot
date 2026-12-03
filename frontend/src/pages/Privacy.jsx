import { Link } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";

import HelpContacts from "../components/HelpContacts";

const STORE_ITEMS = ["storeAccount", "storeChats", "storeRatings", "storeGuest"];

/**
 * Plain-language summary of what GovBot stores and why, in the interface language. It
 * describes the system as built (see CLAUDE.md §4.3 for the masking and history limits).
 * `privacy.draft` stays until the owner has had the wording checked by a lawyer.
 */
export default function Privacy() {
  const { t } = useTranslation();
  return (
    <article className="page prose">
      <h1>{t("privacy.title")}</h1>
      <p className="ds-note">{t("privacy.draft")}</p>

      <h2>{t("privacy.whatTitle")}</h2>
      <p>{t("privacy.whatText")}</p>

      <h2>{t("privacy.storeTitle")}</h2>
      <ul>
        {STORE_ITEMS.map((key) => (
          <li key={key}>{t(`privacy.${key}`)}</li>
        ))}
      </ul>

      <h2>{t("privacy.leaveTitle")}</h2>
      <p>{t("privacy.leaveText")}</p>

      <h2>{t("privacy.choicesTitle")}</h2>
      <ul>
        <li>
          <Trans i18nKey="privacy.choicesExport" components={[<Link key="profile" to="/profile" aria-label={t("nav.profile")} />]} />
        </li>
        <li>{t("privacy.choicesLogout")}</li>
        <li>{t("privacy.choicesRetention")}</li>
      </ul>

      <h2>{t("help.title")}</h2>
      <HelpContacts />
    </article>
  );
}
