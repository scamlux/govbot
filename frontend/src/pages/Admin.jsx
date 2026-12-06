import { useState } from "react";
import { useTranslation } from "react-i18next";

import AnalyticsPanel from "./admin/AnalyticsPanel";
import CategoriesPanel from "./admin/CategoriesPanel";
import ConversationsPanel from "./admin/ConversationsPanel";
import KnowledgePanel from "./admin/KnowledgePanel";
import OverviewPanel from "./admin/OverviewPanel";
import ScenariosPanel from "./admin/ScenariosPanel";
import SystemPanel from "./admin/SystemPanel";
import UsagePanel from "./admin/UsagePanel";
import UsersPanel from "./admin/UsersPanel";
import { SECTIONS } from "./admin/constants";

export default function Admin() {
  const { t } = useTranslation();
  const [tab, setTab] = useState("overview");
  // C2 — jumping from a catalog gap to a prefilled "create scenario" form.
  const [scenarioPrefill, setScenarioPrefill] = useState(null);

  const createScenarioFrom = (question) => {
    setScenarioPrefill(question);
    setTab("scenarios");
  };

  return (
    <div className="page admin">
      <div className="admin-head">
        <h1>{t("admin.title")}</h1>
      </div>

      {/* R6 — side navigation (plain buttons + aria-current; no fake tab semantics). */}
      <div className="admin-layout">
        <nav className="admin-nav" aria-label={t("admin.title")}>
          {SECTIONS.map((key) => (
            <button
              key={key}
              type="button"
              aria-current={tab === key ? "page" : undefined}
              onClick={() => setTab(key)}
            >
              {t(`admin.${key}`)}
            </button>
          ))}
        </nav>

        <div className="admin-panels">
          {tab === "overview" && <OverviewPanel onGo={setTab} onCreateScenario={createScenarioFrom} />}
          {tab === "users" && <UsersPanel />}
          {tab === "conversations" && <ConversationsPanel />}
          {tab === "categories" && <CategoriesPanel />}
          {tab === "scenarios" && (
            <ScenariosPanel
              prefill={scenarioPrefill}
              onPrefillConsumed={() => setScenarioPrefill(null)}
            />
          )}
          {tab === "knowledge" && <KnowledgePanel />}
          {tab === "analytics" && <AnalyticsPanel onCreateScenario={createScenarioFrom} />}
          {tab === "usage" && <UsagePanel />}
          {tab === "system" && <SystemPanel />}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------- R6 Overview --------------------------- */
