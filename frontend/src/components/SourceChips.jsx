import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

import Icon from "./Icon";

const ORIGIN_KEYS = { scenario: "trust.originCatalog", kb: "trust.originKb", web: "trust.originWeb" };
const TYPE_ICONS = { scenario: "book", kb: "law", web: "globe" };

/** Citation chips under an answer. */
export default function SourceChips({ sources }) {
  const { t } = useTranslation();
  return (
    <div className="msg-sources">
      <span className="msg-sources-label">{t("chat.sources")}</span>
      <div className="msg-sources-chips">
        {sources.map((s, i) => (
          <SourceChip
            key={`${s.type || "scenario"}-${s.slug || s.source_url || s.url || i}`}
            source={s}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * A single citation chip with exactly one link, icon by type:
 *  - scenario (or legacy, no type): internal link to /scenarios/{slug} (the detail page
 *    carries the official source link);
 *  - kb: external link to the official source (KB chunks have no catalog slug);
 *  - web: external link + a "live search" badge.
 */
function SourceChip({ source }) {
  const { t } = useTranslation();
  const type = source.type || "scenario";
  const title = source.title || source.slug || source.source_url || source.url || "";
  // Say where a citation comes from; web results are visibly not curated.
  const origin =
    type !== "web" && ORIGIN_KEYS[type] ? (
      <span className={`source-chip-origin origin-${type}`}>{t(ORIGIN_KEYS[type])}</span>
    ) : null;
  const icon = <Icon name={TYPE_ICONS[type] || "book"} size={16} className="source-chip-icon" />;
  // QA-19 — web-search sources are untrusted: only http(s) may become a link.
  const rawHref = source.source_url || source.url || "";
  const href = /^https?:\/\//i.test(rawHref) ? rawHref : "";

  let label;
  if (type === "scenario" && source.slug) {
    label = (
      <Link className="source-chip-link" to={`/scenarios/${source.slug}`}>
        {title}
      </Link>
    );
  } else if (href) {
    label = (
      <a className="source-chip-link" href={href} target="_blank" rel="noopener noreferrer">
        {title}
      </a>
    );
  } else {
    label = <span className="source-chip-link">{title}</span>;
  }

  return (
    <span className="source-chip">
      {icon}
      {origin}
      {label}
      {type === "web" && <span className="source-chip-badge">{t("chat.liveBadge")}</span>}
    </span>
  );
}
