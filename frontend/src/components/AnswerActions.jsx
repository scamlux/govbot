import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import ActionMenu from "./ActionMenu";
import Icon from "./Icon";
import { canShare, hapticTap, shareText } from "../native/bridge";
import { useSpeechOutput } from "../hooks/useSpeechOutput";

const COPIED_MS = 2000;

/**
 * Under a real answer: "Helpful" / "Not helpful" as visible text buttons (when the
 * message is persisted and can be rated) and a "⋯" menu with the rest.
 */
export default function AnswerActions({
  text,
  lang,
  canRate,
  feedback,
  onFeedback,
  onToggleHelp,
}) {
  return (
    <div className="answer-actions">
      {canRate && <FeedbackBar feedback={feedback} onFeedback={onFeedback} />}
      <AnswerMenu text={text} lang={lang} onToggleHelp={onToggleHelp} />
    </div>
  );
}

function AnswerMenu({ text, lang, onToggleHelp }) {
  const { t } = useTranslation();
  const { supported: canSpeak, speaking, speak, stop } = useSpeechOutput(lang);
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard blocked (permissions / insecure context): no "Copied" confirmation.
      return;
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
  };

  const items = [
    canSpeak && {
      id: "speak",
      icon: speaking ? "stop" : "volume",
      label: speaking ? t("chat.stopReading") : t("chat.readAloud"),
      onSelect: () => (speaking ? stop() : speak(text)),
    },
    { id: "copy", icon: "copy", label: t("chat.copy"), onSelect: copy },
    canShare() && {
      id: "share",
      icon: "share",
      label: t("native.share"),
      onSelect: () => {
        hapticTap();
        shareText({
          title: "GovBot",
          text: `${text}\n\n${t("native.shareSignature")}`,
          url: window.location.origin,
        });
      },
    },
    {
      id: "help",
      icon: "phone",
      label: t("chat.help"),
      onSelect: onToggleHelp,
    },
  ].filter(Boolean);

  return (
    <>
      <ActionMenu label={t("chat.moreActions")} items={items} />
      {copied && (
        <span className="ds-note answer-copied" role="status">
          {t("chat.copied")}
        </span>
      )}
    </>
  );
}

function FeedbackBar({ feedback, onFeedback }) {
  const { t } = useTranslation();
  const [rating, setRating] = useState(feedback?.rating ?? null);
  const [showReason, setShowReason] = useState(false);
  const [reason, setReason] = useState(feedback?.reason ?? "");

  const rate = (value) => {
    hapticTap();
    setRating(value);
    setShowReason(value === "down");
    onFeedback(value, value === "down" ? reason : "");
  };

  const submitReason = () => {
    setShowReason(false);
    onFeedback("down", reason);
  };

  const button = (value, icon, labelKey) => (
    <button
      type="button"
      className={rating === value ? "fb-btn fb-btn-text active" : "fb-btn fb-btn-text"}
      aria-pressed={rating === value}
      onClick={() => rate(value)}
    >
      <Icon name={icon} size={18} />
      <span>{t(labelKey)}</span>
    </button>
  );

  return (
    <div className="msg-feedback">
      {button("up", "thumbUp", "chat.feedbackUp")}
      {button("down", "thumbDown", "chat.feedbackDown")}
      {showReason && (
        <div className="fb-reason">
          <textarea
            rows={3}
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("chat.feedbackReasonPlaceholder")}
            aria-label={t("chat.feedbackReasonPlaceholder")}
          />
          <button type="button" className="btn btn-primary btn-sm" onClick={submitReason}>
            {t("common.send")}
          </button>
        </div>
      )}
    </div>
  );
}
