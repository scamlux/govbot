import { useTranslation } from "react-i18next";

import { AiDisclaimer } from "../components/AiNotice";
import Icon from "../components/Icon";

/**
 * Message box: textarea, mic (when dictation is supported) and one round button that is
 * "send" while idle and "stop" while a reply streams.
 */
export default function Composer({
  input,
  inputRef,
  maxChars,
  sending,
  voice,
  onChange,
  onSubmit,
  onStop,
}) {
  const { t } = useTranslation();
  const nearLimit = input.length > maxChars * 0.8;

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit();
  };
  const handleKeyDown = (e) => {
    // QA-16 — Enter that confirms an IME composition (keyCode 229 on some browsers) must
    // not send a half-typed message.
    if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      onSubmit();
    }
  };

  return (
    <div className="chat-composer">
      <form className="chat-input-bar" onSubmit={handleSubmit}>
        <textarea
          ref={inputRef}
          className="chat-input"
          rows={1}
          maxLength={maxChars}
          placeholder={t("chat.placeholder")}
          value={input}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          aria-label={t("chat.placeholder")}
        />
        {nearLimit && (
          <span className="char-counter" aria-live="polite">
            {input.length}/{maxChars}
          </span>
        )}
        {voice.supported && (
          <button
            type="button"
            className={voice.listening ? "chat-mic listening" : "chat-mic"}
            onClick={voice.toggle}
            aria-label={t("chat.voiceInput")}
            aria-pressed={voice.listening}
          >
            <Icon name="mic" size={20} />
          </button>
        )}
        {sending ? (
          <button
            type="button"
            className="chat-send chat-stop"
            onClick={onStop}
            aria-label={t("chat.stopAnswer")}
          >
            <Icon name="stop" size={20} />
          </button>
        ) : (
          <button
            type="submit"
            className="chat-send"
            disabled={!input.trim()}
            aria-label={t("common.send")}
          >
            <Icon name="send" size={20} />
          </button>
        )}
      </form>
      <AiDisclaimer />
    </div>
  );
}
