import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { adminApi } from "../../api/endpoints";
import Spinner from "../../components/Spinner";

export default function UsagePanel() {
  const { t } = useTranslation();
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);

  useEffect(() => {
    let active = true;
    setData(null);
    adminApi
      .analyticsUsage(days)
      .then(({ data }) => active && setData(data))
      .catch(() => active && setData(null));
    return () => {
      active = false;
    };
  }, [days]);

  const maxMsg = data ? Math.max(1, ...data.series.map((d) => d.messages)) : 1;

  return (
    <section className="admin-card">
      <div className="admin-card-head">
        <h2>{t("admin.usage")}</h2>
        <label className="field field-sm analytics-period">
          <span>{t("admin.period")}</span>
          <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>7</option>
            <option value={30}>30</option>
            <option value={90}>90</option>
          </select>
        </label>
      </div>
      {!data ? (
        <Spinner />
      ) : (
        <>
          <div className="kpi-row">
            <div className="kpi-tile">
              <span className="kpi-value">{data.totals.messages}</span>
              <span className="kpi-label">{t("admin.messages")}</span>
            </div>
            <div className="kpi-tile">
              <span className="kpi-value">{data.totals.conversations}</span>
              <span className="kpi-label">{t("admin.conversationsShort")}</span>
            </div>
            <div className="kpi-tile">
              <span className="kpi-value">{data.totals.active_users}</span>
              <span className="kpi-label">{t("admin.activeUsers")}</span>
            </div>
          </div>

          <div className="analytics-grid">
            <section className="analytics-block">
              <h3>{t("admin.messagesPerDay")}</h3>
              <div className="bar-chart" role="img" aria-label={t("admin.messagesPerDay")}>
                {data.series.map((d) => (
                  <div
                    key={d.date}
                    className="bar"
                    style={{ height: `${Math.round((d.messages / maxMsg) * 100)}%` }}
                  />
                ))}
              </div>
            </section>

            <section className="analytics-block">
              <h3>{t("admin.byLanguage")}</h3>
              {data.by_language.length === 0 ? (
                <p className="muted">—</p>
              ) : (
                <ul className="term-list">
                  {data.by_language.map((l) => (
                    <li key={l.language}>
                      <span>{l.language?.toUpperCase()}</span>
                      <span className="count-badge">{l.messages}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </section>
  );
}

// ---- C3: System health ----
