import { useTranslation } from "react-i18next";

import { useAuth } from "../auth/AuthContext";
import { useConfig } from "../config/ConfigContext";
import AppDownloadCard from "../components/AppDownloadCard";
import AskBox from "../components/AskBox";
import CatalogGroups from "../components/CatalogGroups";
import { GirihFrieze, HeroArch } from "../components/Ornaments";

export default function Landing() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { guest_chat: guestChat } = useConfig();
  const canChat = Boolean(user) || Boolean(guestChat);

  return (
    <div className="landing lp">
      <GirihFrieze />
      <section className="lp-hero" aria-labelledby="hero-title">
        <HeroArch />
        <div className="lp-hero-inner">
          <h1 id="hero-title" className="lp-h1">
            {t("civic.landing.h1a")}{" "}
            <br />
            <span className="lp-accent">{t("civic.landing.h1b")}</span>
          </h1>
          <p className="lp-lead">{t("civic.landing.lead")}</p>
          <AskBox canChat={canChat} guestChat={Boolean(guestChat)} />
        </div>
      </section>

      <CatalogGroups />

      <section className="lp-sec lp-sec-tight lp-app">
        <div className="lp-wrap lp-wrap-narrow">
          <AppDownloadCard />
        </div>
      </section>
    </div>
  );
}
