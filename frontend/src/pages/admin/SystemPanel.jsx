import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { adminApi } from "../../api/endpoints";
import Spinner from "../../components/Spinner";

export default function SystemPanel() {
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    adminApi
      .health()
      .then(({ data }) => active && setData(data))
      .catch(() => active && setError(true));
    return () => {
      active = false;
    };
  }, []);

  if (error) return <p className="form-error">{t("errors.generic")}</p>;
  if (!data) return <Spinner />;

  const embedOk = data.embeddings.present >= data.embeddings.expected && data.embeddings.expected > 0;

  return (
    <section className="admin-card">
      <div className="admin-card-head">
        <h2>{t("admin.system")}</h2>
      </div>
      <div className="status-grid">
        <div className={`status-card ${data.database.ok ? "ok" : "bad"}`}>
          <span className="status-label">{t("admin.database")}</span>
          <span className="status-value">{data.database.ok ? "OK" : "DOWN"}</span>
        </div>
        <div className={`status-card ${data.openai.mode === "live" ? "ok" : "warn"}`}>
          <span className="status-label">OpenAI</span>
          <span className="status-value">{data.openai.mode.toUpperCase()}</span>
        </div>
        <div className={`status-card ${embedOk ? "ok" : "warn"}`}>
          <span className="status-label">{t("admin.embeddings")}</span>
          <span className="status-value">
            {data.embeddings.present}/{data.embeddings.expected}
          </span>
        </div>
        <div className="status-card">
          <span className="status-label">{t("admin.rateLimit")}</span>
          <span className="status-value">{data.throttles.burst || "—"}</span>
        </div>
      </div>

      <div className="analytics-grid">
        <section className="analytics-block">
          <h3>{t("admin.totals")}</h3>
          <ul className="term-list">
            <li><span>{t("admin.users")}</span><span className="count-badge">{data.counts.users}</span></li>
            <li><span>{t("admin.conversationsShort")}</span><span className="count-badge">{data.counts.conversations}</span></li>
            <li><span>{t("admin.messages")}</span><span className="count-badge">{data.counts.messages}</span></li>
            <li><span>{t("admin.scenarios")}</span><span className="count-badge">{data.counts.scenarios_published}</span></li>
          </ul>
        </section>
      </div>
    </section>
  );
}
