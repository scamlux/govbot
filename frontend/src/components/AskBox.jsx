import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { useSpeechInput } from "../hooks/useSpeechInput";
import { askAiTarget } from "../utils/pendingQuestion";
import Icon from "./Icon";

const EXAMPLE_KEYS = ["suggestion1", "suggestion2", "suggestion3", "suggestion4"];

/**
 * Landing ask field. Submit stays disabled while empty; the mic exists only where the
 * Web Speech API does; example chips submit their text through `askAiTarget`.
 */
export default function AskBox({ canChat, guestChat }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [question, setQuestion] = useState("");
  const voice = useSpeechInput({ lang: i18n.language, onResult: setQuestion });
  const trimmed = question.trim();

  const send = (text) => {
    const target = askAiTarget({ canChat, question: text });
    navigate(target.to, { state: target.state });
  };

  const onSubmit = (event) => {
    event.preventDefault();
    if (trimmed) send(trimmed);
  };

  return (
    <div className="lp-askbox">
      <form className="lp-ask" onSubmit={onSubmit}>
        <label htmlFor="lp-ask-input" className="visually-hidden">{t("civic.landing.askLabel")}</label>
        <input
          id="lp-ask-input"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={t("civic.landing.askPlaceholder")}
          autoComplete="off"
        />
        {voice.supported && (
          <button
            type="button"
            className={voice.listening ? "lp-ask-mic listening" : "lp-ask-mic"}
            aria-label={t("civic.landing.mic")}
            aria-pressed={voice.listening}
            onClick={voice.toggle}
          >
            <Icon name="mic" size={20} />
          </button>
        )}
        <button type="submit" className="lp-ask-go" disabled={!trimmed}>
          {t("cta.ask")} <Icon name="arrow" size={18} />
        </button>
      </form>

      <ul className="lp-chips lp-examples">
        {EXAMPLE_KEYS.map((key) => {
          const text = t(`chat.${key}`);
          return (
            <li key={key}>
              <button type="button" className="ds-chip" data-testid="lp-example" onClick={() => send(text)}>
                {text}
              </button>
            </li>
          );
        })}
      </ul>

      {!canChat ? (
        <Link to="/login" className="lp-note lp-note-link">{t("civic.landing.signInToAsk")}</Link>
      ) : (
        guestChat && <p className="lp-note">{t("civic.landing.noSignup")}</p>
      )}
    </div>
  );
}
