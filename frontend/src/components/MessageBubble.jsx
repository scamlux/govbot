import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { useTranslation } from "react-i18next";

import AnswerActions from "./AnswerActions";
import HelpContacts from "./HelpContacts";
import Icon from "./Icon";
import SourceChips from "./SourceChips";
import { markdownComponents } from "./markdownLinks";

// Canned replies that are not real answers — no "ungrounded" warning or actions for them.
const NON_ANSWER_MODELS = new Set(["mock", "catalog", "fallback"]);

/**
 * A single chat message.
 *
 * A real assistant answer additionally renders:
 *  - source chips (B2) with their origin (catalog / knowledge base / web);
 *  - one quiet note line merging "answered in …" and "no verified material" (A6);
 *  - two visible feedback buttons (A2, persisted messages only) and a "⋯" menu with
 *    Read aloud (when a voice exists), Copy, Share (when available) and Help.
 *    "Not helpful" also reveals the official contact lines (C6 hand-off).
 * `actions` is an optional node rendered inside error/degraded notices (e.g. a sign-in button).
 */
export default function MessageBubble({
  role,
  content,
  pending = false,
  sources = [],
  messageId,
  feedback = null,
  onFeedback,
  language,
  uiLanguage,
  langNames,
  model,
  kind,
  onRetry,
  actions,
}) {
  const { t, i18n } = useTranslation();
  const isUser = role === "user";
  // Error / degraded (fallback) replies are notices, not answers: no rating, no menu.
  const noticeKind = !isUser && !pending ? kind || (model === "fallback" ? "degraded" : null) : null;
  const canRate =
    !isUser &&
    !pending &&
    !noticeKind &&
    typeof messageId === "number" &&
    typeof onFeedback === "function";
  const hasSources = !isUser && Array.isArray(sources) && sources.length > 0;
  const isRealAnswer = !isUser && !pending && !!content && !NON_ANSWER_MODELS.has(model);
  // A6 — only flag persisted/streamed real answers; error and stopped bubbles have string ids.
  const showUngrounded = isRealAnswer && !hasSources && typeof messageId === "number";
  const answerLang = language || uiLanguage || i18n.language;
  const showAnsweredIn = !isUser && language && uiLanguage && language !== uiLanguage;
  const [rated, setRated] = useState(feedback?.rating ?? null);
  const [helpOpen, setHelpOpen] = useState(false);

  if (noticeKind) {
    return (
      <div className="bubble-row assistant">
        <div className="bubble-avatar" aria-hidden="true" />
        <div className="bubble">
          <div className={`notice notice-${noticeKind === "error" ? "error" : "info"}`} role={noticeKind === "error" ? "alert" : "status"}>
            <Icon name={noticeKind === "error" ? "alert" : "info"} size={22} className="notice-icon" />
            <div className="notice-body">
              <strong className="notice-title">
                {noticeKind === "error" ? t("r6.errorTitle") : t("r6.degradedTitle")}
              </strong>
              <div className="notice-text markdown">
                <ReactMarkdown components={markdownComponents}>{content || ""}</ReactMarkdown>
              </div>
              {hasSources && <SourceChips sources={sources} />}
              {typeof onRetry === "function" && (
                <button type="button" className="btn btn-outline btn-sm notice-retry" onClick={onRetry}>
                  <Icon name="refresh" size={18} /> {t("r6.retry")}
                </button>
              )}
              {actions}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const showHandoff = (canRate && rated === "down") || helpOpen;

  return (
    <div className={isUser ? "bubble-row user" : "bubble-row assistant"}>
      {!isUser && <div className="bubble-avatar" aria-hidden="true" />}
      <div className="bubble">
        <div className="bubble-author">{isUser ? t("chat.you") : t("chat.assistant")}</div>
        {isUser ? (
          <p className="bubble-plain">{content}</p>
        ) : pending && !content ? (
          <TypingDots label={t("common.loading")} />
        ) : (
          <div className="bubble-md markdown">
            <ReactMarkdown components={markdownComponents}>{content || ""}</ReactMarkdown>
            {pending && <span className="cursor-blink" aria-hidden="true">▋</span>}
          </div>
        )}

        {(showAnsweredIn || showUngrounded) && (
          <p className="answer-note">
            {showAnsweredIn && (
              <span>{t("chat.answeredIn", { lang: langNames?.[language] || language })}</span>
            )}
            {showAnsweredIn && showUngrounded && " · "}
            {showUngrounded && <span>{t("trust.ungrounded")}</span>}
          </p>
        )}
        {hasSources && <SourceChips sources={sources} />}
        {isRealAnswer && (
          <div className="bubble-footer">
            <AnswerActions
              text={content}
              lang={answerLang}
              canRate={canRate}
              feedback={feedback}
              onFeedback={(rating, reason) => {
                setRated(rating);
                onFeedback(messageId, rating, reason);
              }}
              onToggleHelp={() => setHelpOpen((open) => !open)}
            />
            {showHandoff && (
              <div className="msg-handoff">
                <HelpContacts
                  compact
                  intro={canRate && rated === "down" ? t("help.notHelpful") : undefined}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** "Assistant is typing" indicator: three brand-colored dots pulsing in sequence. */
function TypingDots({ label }) {
  return (
    <div className="typing-dots" role="status" aria-label={label}>
      <span />
      <span />
      <span />
    </div>
  );
}
