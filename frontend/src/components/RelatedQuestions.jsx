import { useTranslation } from "react-i18next";

/**
 * R5 — "Related questions" suggestion chips shown under an assistant reply.
 * Renders at most 2 clickable chips; picking one re-asks that question via `onPick`.
 * `enabled` is false after the first answer of a conversation. Renders nothing when
 * disabled or empty, so the caller can mount it unconditionally.
 */
const MAX_CHIPS = 2;

export default function RelatedQuestions({ items = [], onPick, enabled = true }) {
  const { t } = useTranslation();
  if (!enabled || !Array.isArray(items) || items.length === 0) return null;

  return (
    <div className="related-questions">
      <span className="related-questions-label">{t("chat.relatedTitle")}</span>
      <div className="related-questions-chips">
        {items.slice(0, MAX_CHIPS).map((q) => (
          <button
            key={q.slug || q.title}
            type="button"
            className="chip"
            onClick={() => onPick?.(q.title)}
          >
            {q.title}
          </button>
        ))}
      </div>
    </div>
  );
}
