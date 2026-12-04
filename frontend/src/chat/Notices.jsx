import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

import Icon from "../components/Icon";

/** Banner shown while answers come from the catalog because the AI is unavailable. */
export function DegradedBanner() {
  const { t } = useTranslation();
  return (
    <div className="notice notice-info chat-notice" role="status">
      <Icon name="info" size={20} className="notice-icon" />
      <span>{t("r6.degradedBanner")}</span>
    </div>
  );
}

/** One quiet line above the composer for guests. */
export function GuestLine() {
  const { t } = useTranslation();
  return (
    <p className="ds-note chat-guest-line" role="note">
      {t("chat.guestLine")}{" "}
      <Link to="/login" state={{ from: { pathname: "/chat" } }} className="lp-note-link">
        {t("nav.login")}
      </Link>
    </p>
  );
}
