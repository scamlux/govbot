import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { useAuth } from "../auth/AuthContext";
import { useConfig } from "../config/ConfigContext";
import app from "../config/app.json";
import { askAiTarget } from "../utils/pendingQuestion";
import HelpContacts, { HelpLinks } from "./HelpContacts";

/** Compact footer: hotlines, four page links, help links + Android app, one legal line. */
export default function Footer() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { guest_chat: guestChat } = useConfig();
  // The footer "Ask" goes where every other ask CTA goes (chat, or login that keeps the question).
  const ask = askAiTarget({ canChat: Boolean(user) || Boolean(guestChat), question: "" });

  return (
    <footer className="site-footer" id="help">
      <div className="st-container footer-body">
        <HelpContacts compact />

        <div className="footer-cols footer-cols--2">
          <nav className="footer-col" aria-label={t("footer.navTitle")}>
            <h2 className="footer-heading">{t("footer.navTitle")}</h2>
            <ul>
              <li><Link to="/scenarios">{t("nav.scenarios")}</Link></li>
              <li><Link to={ask.to} state={ask.state}>{t("cta.ask")}</Link></li>
              <li><Link to="/how">{t("nav.how")}</Link></li>
              <li><Link to="/privacy">{t("footer.privacy")}</Link></li>
            </ul>
          </nav>
          <div className="footer-col">
            <h2 className="footer-heading">{t("footer.help")}</h2>
            <HelpLinks />
            <ul>
              <li><a href={app.android.url} download rel="noopener">{t("footer.android")}</a></li>
            </ul>
          </div>
        </div>

        <div className="footer-legal">
          <p>{t("footer.legal")}</p>
        </div>
      </div>
    </footer>
  );
}
