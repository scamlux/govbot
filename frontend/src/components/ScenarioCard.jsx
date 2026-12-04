import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Icon from "./Icon";

import { stripMarkdown } from "../utils/stripMarkdown";

/** Catalog topic card: title, one-line excerpt, verified badge when checked. */
export default function ScenarioCard({ scenario }) {
  const { t, i18n } = useTranslation();
  return (
    <Link to={`/scenarios/${scenario.slug}`} className="scenario-card">
      <h3>{scenario.title}</h3>
      <p className="scenario-excerpt">{stripMarkdown(scenario.excerpt || "")}</p>
      {scenario.verified_at && (
        <div className="scenario-tags">
          <span className="verified-badge">
            <Icon name="check" size={14} /> {t("trust.verified", { date: new Date(scenario.verified_at).toLocaleDateString(i18n.language) })}
          </span>
        </div>
      )}
    </Link>
  );
}

/** Group topics under their categories, in the categories' API order; empty groups dropped. */
export function groupByCategory(categories, scenarios) {
  return categories
    .map((category) => ({
      category,
      items: scenarios.filter((s) => s.category === category.slug),
    }))
    .filter((group) => group.items.length > 0);
}
