import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { scenariosApi } from "../api/endpoints";
import { CategoryIcon } from "./Icon";
import Section from "./Section";

const SKELETON_COUNT = 7;

/** Landing catalog block: one card per category, linking to `/scenarios#<slug>`. */
export default function CatalogGroups() {
  const { t, i18n } = useTranslation();
  const [state, setState] = useState({ status: "loading", groups: [] });

  useEffect(() => {
    let active = true;
    setState((prev) => ({ ...prev, status: "loading" }));
    scenariosApi
      .categories(i18n.language)
      .then(({ data }) => active && setState({ status: "ready", groups: data }))
      .catch(() => active && setState({ status: "error", groups: [] }));
    return () => {
      active = false;
    };
  }, [i18n.language]);

  if (state.status === "error") return null;

  return (
    <div data-testid="lp-groups">
      <Section id="catalog" title={t("nav.scenarios")}>
        {state.status === "loading" ? (
          <div className="lp-groups" aria-hidden="true">
            {Array.from({ length: SKELETON_COUNT }, (_, i) => (
              <div key={i} className="skeleton skeleton-card" />
            ))}
          </div>
        ) : (
          <div className="lp-groups">
            {state.groups.map((c) => (
              <Link key={c.slug} to={`/scenarios#${c.slug}`} className="ds-card lp-group" data-testid="lp-group">
                <CategoryIcon slug={c.slug} fallback={c.icon} size={26} />
                <span className="lp-group-name">{c.name}</span>
              </Link>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}
