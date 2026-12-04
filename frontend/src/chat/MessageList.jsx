import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

import MessageBubble from "../components/MessageBubble";
import RelatedQuestions from "../components/RelatedQuestions";
import Icon from "../components/Icon";
import Spinner from "../components/Spinner";

const LANG_NAMES = { uz: "O'zbekcha", ru: "Русский", en: "English" };
const SUGGESTION_KEYS = ["suggestion1", "suggestion2", "suggestion3"];
const LOGIN_STATE = { from: { pathname: "/chat" } };

function LoginLink({ children }) {
  return (
    <Link to="/login" state={LOGIN_STATE} className="btn btn-primary btn-sm">
      {children}
    </Link>
  );
}

/** Scrolling transcript: empty state, bubbles, live stream, related chips, guest save card. */
export default function MessageList({
  scrollRef,
  messages,
  loading,
  sending,
  streamingText,
  streamingSources,
  relatedQuestions,
  relatedEnabled,
  showGuestSaveCard,
  onSend,
  onFeedback,
  onRetry,
}) {
  const { t, i18n } = useTranslation();
  const showEmpty = messages.length === 0 && streamingText === null;

  return (
    <div
      className="chat-messages"
      ref={scrollRef}
      role="log"
      aria-live="polite"
      aria-relevant="additions"
      aria-busy={sending}
      tabIndex={0}
    >
      {loading ? (
        <Spinner />
      ) : showEmpty ? (
        <div className="chat-empty">
          <div className="chat-empty-mark" aria-hidden="true">
            <Icon name="chat" size={34} />
          </div>
          <h2>{t("chat.emptyTitle")}</h2>
          <p>{t("chat.emptySubtitle")}</p>
          <div className="suggestions">
            {SUGGESTION_KEYS.map((k) => (
              <button key={k} type="button" className="chip" onClick={() => onSend(t(`chat.${k}`))}>
                {t(`chat.${k}`)}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="chat-column">
          {messages.map((m, idx) => (
            <MessageBubble
              key={m.id}
              role={m.role}
              content={m.content}
              sources={m.sources}
              language={m.language}
              uiLanguage={i18n.language}
              langNames={LANG_NAMES}
              messageId={typeof m.id === "number" ? m.id : undefined}
              feedback={m.feedback}
              onFeedback={onFeedback}
              model={m.model}
              kind={m.kind}
              onRetry={
                m.kind && !m.noRetry && idx === messages.length - 1 && !sending ? onRetry : undefined
              }
              actions={m.loginCta ? <LoginLink>{t("nav.login")}</LoginLink> : undefined}
            />
          ))}
          {streamingText !== null && (
            <MessageBubble role="assistant" content={streamingText} sources={streamingSources} pending />
          )}
          {streamingText === null && !sending && (
            <RelatedQuestions items={relatedQuestions} enabled={relatedEnabled} onPick={onSend} />
          )}
          {showGuestSaveCard && streamingText === null && !sending && (
            <div className="ds-card chat-save-card">
              <p>{t("chat.guestSaveCard")}</p>
              <LoginLink>{t("nav.login")}</LoginLink>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
