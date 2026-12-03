import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { scenariosApi } from "../api/endpoints";
import AskButton from "../components/AskButton";
import Icon, { CategoryIcon } from "../components/Icon";
import ScenarioCard, { groupByCategory } from "../components/ScenarioCard";

const SEARCH_DEBOUNCE_MS = 300;
const SKELETON_COUNT = 6;

/** Search text lives in `?q=` (legacy `?search=` is still read) so back/refresh keep it. */
function useUrlQuery() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQ = (searchParams.get("q") ?? searchParams.get("search") ?? "").trim();
  const [input, setInput] = useState(urlQ);
  const written = useRef(urlQ);

  // External URL changes (back button, "Show all", pills) win over the box;
  // our own debounced writes must not clobber what the user is still typing.
  useEffect(() => {
    if (urlQ === written.current) return;
    written.current = urlQ;
    setInput(urlQ);
  }, [urlQ]);

  useEffect(() => {
    const next = input.trim();
    if (next === urlQ) return undefined;
    const id = setTimeout(() => {
      written.current = next;
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          params.delete("search");
          if (next) params.set("q", next);
          else params.delete("q");
          return params;
        },
        { replace: true }
      );
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [input, urlQ, setSearchParams]);

  return { urlQ, input, setInput, category: searchParams.get("category") || "" };
}

function useCatalogData(lang, category, query, reloadKey) {
  const [categories, setCategories] = useState({ ready: false, list: [] });
  const [result, setResult] = useState({ loading: true, error: false, list: [] });

  useEffect(() => {
    let alive = true;
    scenariosApi
      .categories(lang)
      .then(({ data }) => alive && setCategories({ ready: true, list: data }))
      .catch(() => alive && setCategories({ ready: true, list: [] }));
    return () => {
      alive = false;
    };
  }, [lang]);

  useEffect(() => {
    let alive = true;
    setResult((prev) => ({ ...prev, loading: true, error: false }));
    scenariosApi
      .list(lang, { category: category || undefined, search: query || undefined })
      .then(({ data }) => alive && setResult({ loading: false, error: false, list: data }))
      .catch(() => alive && setResult({ loading: false, error: true, list: [] }));
    return () => {
      alive = false;
    };
  }, [lang, category, query, reloadKey]);

  return { categories, result };
}

export default function ScenarioCatalog() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { urlQ, input, setInput, category } = useUrlQuery();
  const [reloadKey, setReloadKey] = useState(0);
  const { categories, result } = useCatalogData(i18n.language, category, urlQ, reloadKey);

  const wantsGroups = !urlQ && !category;
  const loading = result.loading || (wantsGroups && !categories.ready);
  const groups = wantsGroups ? groupByCategory(categories.list, result.list) : [];
  const grouped = groups.length > 0;

  // Landing links to /scenarios#<slug>: jump there once the sections exist.
  useEffect(() => {
    if (loading || !grouped || !location.hash) return;
    const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    el?.scrollIntoView?.({ block: "start" });
  }, [location.key, location.hash, loading, grouped]);

  const pills = categories.list.filter((c) => c.scenario_count !== 0);

  return (
    <div className="page catalog">
      <div className="section-head st-page-head">
        <h1>{t("nav.scenarios")}</h1>
      </div>

      <input
        type="search"
        className="search-box"
        placeholder={t("scenarios.searchPlaceholder")}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        aria-label={t("common.search")}
      />

      <nav className="filter-row" aria-label={t("nav.scenarios")}>
        <Link to="/scenarios" className={wantsGroups ? "filter-pill active" : "filter-pill"}>
          {t("scenarios.allCategories")}
        </Link>
        {pills.map((c) => (
          <Link
            key={c.slug}
            to={`/scenarios#${c.slug}`}
            className={category === c.slug ? "filter-pill active" : "filter-pill"}
          >
            <CategoryIcon slug={c.slug} fallback={c.icon} size={18} /> {c.name}
          </Link>
        ))}
      </nav>

      <div aria-live="polite" aria-busy={loading}>
        {loading ? (
          <div className="skeleton-grid" aria-hidden="true">
            {Array.from({ length: SKELETON_COUNT }, (_, i) => (
              <div key={i} className="skeleton skeleton-card" />
            ))}
          </div>
        ) : result.error ? (
          <div>
            <p className="form-error">{t("errors.loadScenarios")}</p>
            <button type="button" className="btn btn-outline" onClick={() => setReloadKey((k) => k + 1)}>
              {t("common.retry")}
            </button>
          </div>
        ) : result.list.length === 0 ? (
          <div className="catalog-empty">
            <p className="muted">{t("scenarios.noResults")}</p>
            <div className="catalog-empty-actions">
              <AskButton question={urlQ}>
                <Icon name="chat" size={20} />
              </AskButton>
              {(urlQ || category) && (
                <button type="button" className="ds-btn ds-btn--ghost" onClick={() => navigate("/scenarios")}>
                  {t("scenarios.showAll")}
                </button>
              )}
            </div>
          </div>
        ) : grouped ? (
          groups.map(({ category: c, items }) => (
            <section key={c.slug} id={c.slug} className="catalog-group" aria-labelledby={`group-${c.slug}`}>
              <h2 id={`group-${c.slug}`}>
                <CategoryIcon slug={c.slug} fallback={c.icon} size={22} /> {c.name}
              </h2>
              <div className="scenario-grid">
                {items.map((s) => <ScenarioCard key={s.slug} scenario={s} />)}
              </div>
            </section>
          ))
        ) : (
          <div className="scenario-grid">
            {result.list.map((s) => <ScenarioCard key={s.slug} scenario={s} />)}
          </div>
        )}
      </div>
    </div>
  );
}
