import { useTranslation } from "react-i18next";

import AppDownloadCard from "../components/AppDownloadCard";
import AskButton from "../components/AskButton";
import Icon from "../components/Icon";
import Section from "../components/Section";
import { Phone, ScreenAsk, ScreenDocs, ScreenSources } from "./how/PhoneScreens";

const STEPS = [
  { key: "g1", Screen: ScreenAsk },
  { key: "g2", Screen: ScreenSources },
  { key: "g3", Screen: ScreenDocs },
];

/** "How an answer is made": the protection stage (s2) is covered by the privacy principle. */
const STAGES = ["s1", "s3", "s4", "s5"];

const PRINCIPLES = [
  { key: "pr1", icon: "law" },
  { key: "pr2", icon: "shield" },
  { key: "pr3", icon: "check" },
  { key: "pr4", icon: "globe" },
];

const ROADMAP = [
  { key: "r1", badge: "now", live: true },
  { key: "r2", badge: "next" },
  { key: "r3", badge: "plan" },
  { key: "r4", badge: "future" },
];

/** /how — what used to be /about and /guide, in one page: 3 steps, 4 stages, 4 principles, roadmap, app. */
export default function How() {
  const { t } = useTranslation();

  return (
    <div className="lp lp-how">
      <header className="lp-page-hero">
        <h1 className="ds-h1">{t("civic.how.h1")}</h1>
        <p className="ds-lead">{t("civic.how.lead")}</p>
      </header>

      <section className="lp-sec" aria-label={t("civic.how.h1")}>
        <div className="lp-wrap">
          <ol className="how-grid how-grid--3">
            {STEPS.map(({ key, Screen }, i) => (
              <li key={key} data-testid="how-step">
                <div className="ds-card how-card how-card--step">
                  <Phone><Screen t={t} /></Phone>
                  <span className="how-step-label">{t("civic.guide.stepN", { n: i + 1 })}</span>
                  <h2 className="how-card-title">{t(`civic.guide.${key}`)}</h2>
                  <p>{t(`civic.guide.${key}Text`)}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <Section band title={t("civic.about.pipelineTitle")}>
        <ol className="how-grid how-grid--4">
          {STAGES.map((key, i) => (
            <li key={key} data-testid="how-stage">
              <div className="ds-card how-card how-card--soft">
                <span className="how-step-n" aria-hidden="true">{i + 1}</span>
                <h3 className="how-card-title">{t(`civic.about.${key}`)}</h3>
                <p>{t(`civic.about.${key}Text`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      <Section title={t("civic.about.principlesTitle")}>
        <ul className="how-grid how-grid--4">
          {PRINCIPLES.map(({ key, icon }) => (
            <li key={key} data-testid="how-principle">
              <div className="ds-card how-card">
                <span className="how-card-icon"><Icon name={icon} size={26} /></span>
                <h3 className="how-card-title">{t(`civic.about.${key}`)}</h3>
                <p>{t(`civic.about.${key}Text`)}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t("civic.about.roadmapTitle")}>
        <ol className="how-grid how-grid--4">
          {ROADMAP.map(({ key, badge, live }) => (
            <li key={key} data-testid="how-roadmap">
              <div className={live ? "ds-card how-card is-live" : "ds-card how-card"}>
                <span className={live ? "ds-chip how-badge is-on" : "ds-chip how-badge"}>{t(`civic.about.${badge}`)}</span>
                <h3 className="how-card-title">{t(`civic.about.${key}`)}</h3>
                <p>{t(`civic.about.${key}Text`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      <section className="lp-sec lp-sec-tight">
        <div className="lp-wrap lp-wrap-narrow">
          <AppDownloadCard />
        </div>
      </section>

      <section className="lp-closing">
        <AskButton className="ds-btn ds-btn--primary how-cta" />
      </section>
    </div>
  );
}
