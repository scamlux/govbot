import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";

import { scenariosApi } from "../api/endpoints";
import Spinner from "../components/Spinner";
import Icon from "../components/Icon";
import TopicActions from "../components/TopicActions";
import { markdownComponents } from "../components/markdownLinks";

const PROGRESS_KEY = (slug) => `govbot.checklist.${slug}`;

function readProgress(slug) {
  try {
    return JSON.parse(localStorage.getItem(PROGRESS_KEY(slug)) || "[]");
  } catch {
    return [];
  }
}

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/** C1 + C2 — documents checklist whose ticks are remembered on this device. */
function Checklist({ slug, items }) {
  const { t } = useTranslation();
  const [done, setDone] = useState(() => new Set(readProgress(slug)));

  useEffect(() => {
    setDone(new Set(readProgress(slug)));
  }, [slug]);

  const toggle = (item) => {
    setDone((prev) => {
      const next = new Set(prev);
      if (next.has(item)) next.delete(item);
      else next.add(item);
      try {
        localStorage.setItem(PROGRESS_KEY(slug), JSON.stringify([...next]));
      } catch {
        /* private mode — progress just isn't remembered */
      }
      return next;
    });
  };

  return (
    <section className="checklist-box" aria-labelledby="checklist-title">
      <h2 id="checklist-title">{t("scenarios.documents")}</h2>
      <ul>
        {items.map((item) => (
          <li key={item}>
            <label>
              <input type="checkbox" checked={done.has(item)} onChange={() => toggle(item)} />
              <span className={done.has(item) ? "done" : undefined}>{item}</span>
            </label>
          </li>
        ))}
      </ul>
      <p className="checklist-progress" aria-live="polite">
        {t("scenarios.progress", { done: items.filter((i) => done.has(i)).length, total: items.length })}
      </p>
    </section>
  );
}

/** One quiet line: «Source: host ↗ · verified {date}» or «… · updated {date}». */
function MetaLine({ scenario }) {
  const { t, i18n } = useTranslation();
  const fmt = (d) => new Date(d).toLocaleDateString(i18n.language);
  const freshness = scenario.verified_at
    ? t("r6.metaVerifiedShort", { date: fmt(scenario.verified_at) })
    : t("r6.metaUpdatedShort", { date: fmt(scenario.updated_at) });

  return (
    <p className="meta-strip">
      <Icon name="info" size={16} className="meta-icon" />
      {scenario.source_url && (
        <>
          <span>
            {t("r6.metaSource")}:{" "}
            <a className="source-link" href={scenario.source_url} target="_blank" rel="noopener noreferrer">
              {hostOf(scenario.source_url)}
              <span aria-hidden="true">&nbsp;↗</span>
            </a>
          </span>
          <span className="meta-sep" aria-hidden="true">·</span>
        </>
      )}
      <span>{freshness}</span>
    </p>
  );
}

export default function ScenarioDetail() {
  const { slug } = useParams();
  const { t, i18n } = useTranslation();
  const [scenario, setScenario] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    scenariosApi
      .detail(slug, i18n.language)
      .then(({ data }) => active && setScenario(data))
      .catch(() => active && setError(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [slug, i18n.language]);

  useEffect(() => {
    if (scenario?.title) document.title = `${scenario.title} — GovBot`;
    // QA-20 — an unknown topic used to keep the English template title.
    else if (!loading && error) document.title = `${t("scenarios.notFoundOne")} — GovBot`;
  }, [scenario, loading, error, t]);

  if (loading) return <div className="page"><Spinner /></div>;
  if (error || !scenario) {
    return (
      <div className="page notfound">
        <h1>{t("scenarios.notFoundOne")}</h1>
        <div className="notfound-actions">
          <Link to="/scenarios" className="btn btn-outline">{t("scenarios.backToCatalog")}</Link>
        </div>
      </div>
    );
  }

  const checklist = scenario.checklist || [];

  return (
    <article className="page scenario-detail">
      <nav aria-label="breadcrumb" className="breadcrumbs">
        <ol>
          <li><Link to="/scenarios">{t("nav.scenarios")}</Link></li>
          {scenario.category?.slug && (
            <li>
              <Link to={`/scenarios#${scenario.category.slug}`}>{scenario.category.name}</Link>
            </li>
          )}
        </ol>
      </nav>

      <header className="detail-head">
        <h1>{scenario.title}</h1>
        <MetaLine scenario={scenario} />
      </header>

      <div className="markdown detail-body">
        <ReactMarkdown components={markdownComponents}>{scenario.body}</ReactMarkdown>
      </div>

      {checklist.length > 0 && <Checklist slug={scenario.slug} items={checklist} />}

      <TopicActions scenario={scenario} />
    </article>
  );
}
