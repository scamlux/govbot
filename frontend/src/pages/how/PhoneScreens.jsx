/**
 * Mini phone screens for the three steps on /how, drawn in CSS. Purely decorative: the
 * step text next to them carries the meaning, so the whole stage is aria-hidden.
 */
export function Phone({ children }) {
  return (
    <div className="lp-phone-stage" aria-hidden="true">
      <div className="lp-phone">{children}</div>
    </div>
  );
}

export function ScreenAsk({ t }) {
  return (
    <>
      <b className="lp-ph-title">{t("civic.guide.phHello")}</b>
      <div className="lp-ph-input">
        {t("civic.guide.phInput")}
        <span className="lp-ph-dot" />
      </div>
      <div className="lp-ph-row"><span /><span /></div>
    </>
  );
}

export function ScreenSources({ t }) {
  return (
    <>
      <span className="lp-ph-line">{t("civic.guide.phStep1")}</span>
      <span className="lp-ph-line">{t("civic.guide.phStep2")}</span>
      <span className="lp-ph-line">{t("civic.guide.phStep3")}</span>
      <div className="lp-ph-chips">
        <span className="lp-ph-chip is-ring">my.gov.uz</span>
        <span className="lp-ph-chip">{t("civic.guide.phCatalog")}</span>
      </div>
    </>
  );
}

const DOCS = [
  { key: "phDoc1", done: true },
  { key: "phDoc2", done: true },
  { key: "phDoc3", done: false },
];

export function ScreenDocs({ t }) {
  return (
    <>
      <b className="lp-ph-title">{t("civic.guide.phDocs")}</b>
      {DOCS.map(({ key, done }) => (
        <span key={key} className="lp-ph-doc">
          <span className={done ? "lp-ph-check is-done" : "lp-ph-check"} />
          {t(`civic.guide.${key}`)}
        </span>
      ))}
      <div className="lp-ph-bar"><span /></div>
    </>
  );
}
