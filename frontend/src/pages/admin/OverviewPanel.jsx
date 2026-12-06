import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { adminApi } from "../../api/endpoints";

export default function OverviewPanel({ onGo, onCreateScenario }) {
  const { t, i18n } = useTranslation();
  const [usage, setUsage] = useState(null);
  const [stale, setStale] = useState(null);
  const [gaps, setGaps] = useState(null);
  const [health, setHealth] = useState(null);

  useEffect(() => {
    adminApi.analyticsUsage(30).then(({ data }) => setUsage(data)).catch(() => setUsage({}));
    adminApi.staleScenarios().then(({ data }) => setStale(data)).catch(() => setStale({ count: 0, scenarios: [] }));
    adminApi.analyticsGaps(30).then(({ data }) => setGaps(data.gaps || [])).catch(() => setGaps([]));
    adminApi.health().then(({ data }) => setHealth(data)).catch(() => setHealth(null));
  }, []);

  const totals = usage?.totals || {};
  const tiles = [
    { label: t("admin.totalMessages"), value: totals.messages ?? "—" },
    { label: t("admin.totalConversations"), value: totals.conversations ?? "—" },
    { label: t("admin.activeUsers"), value: totals.active_users ?? "—" },
    { label: t("admin.stale"), value: stale?.count ?? "—" },
  ];

  return (
    <div className="admin-card">
      <div className="admin-card-head">
        <h2>{t("admin.overview")}</h2>
        {health?.status && <span className="pill pill-staff">{health.status}</span>}
      </div>
      <div className="overview-grid">
        {tiles.map((tile) => (
          <div className="stat-tile" key={tile.label}>
            <div className="stat-value">{tile.value}</div>
            <div className="stat-label">{tile.label}</div>
          </div>
        ))}
      </div>

      <section className="analytics-block">
        <h3>{t("admin.stale")}</h3>
        <p className="muted analytics-hint">{t("admin.staleHint", { days: stale?.stale_days ?? 90 })}</p>
        <ul className="gaps-list">
          {(stale?.scenarios || []).slice(0, 8).map((s) => (
            <li key={s.id}>
              <button type="button" className="gap-q" onClick={() => onGo("scenarios")}>
                {s.title?.[i18n.language] || s.title?.en || s.slug}
              </button>
              <span className="gap-count">{s.verified_at || "—"}</span>
            </li>
          ))}
          {stale && stale.count === 0 && <li className="muted">—</li>}
        </ul>
      </section>

      <section className="analytics-block">
        <h3>{t("admin.catalogGaps")}</h3>
        <ul className="gaps-list">
          {(gaps || []).slice(0, 5).map((g) => (
            <li key={g.question}>
              <button type="button" className="gap-q gap-create" onClick={() => onCreateScenario(g.question)}>
                {g.question}
              </button>
              <span className="gap-count">{g.count}</span>
            </li>
          ))}
          {gaps && gaps.length === 0 && <li className="muted">—</li>}
        </ul>
      </section>
    </div>
  );
}

/* ---------------------------- E3 Knowledge base --------------------------- */
