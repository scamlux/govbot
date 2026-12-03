import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import ActionMenu from "./ActionMenu";
import AskButton from "./AskButton";
import Icon from "./Icon";
import {
  canShare,
  hapticTap,
  isNativeApp,
  notificationId,
  reminderTime,
  scheduleReminder,
  shareText,
} from "../native/bridge";
import { buildIcs, downloadIcs } from "../utils/ics";
import { stripMarkdown } from "../utils/stripMarkdown";

const SHARE_EXCERPT_CHARS = 160;
const NATIVE_REMIND_MESSAGES = {
  denied: "native.remindDenied",
  past: "native.remindPast",
};

/** C4 — user-chosen reminder: local notification in the app, `.ics` download on the web. */
function ReminderPanel({ scenario, url, onMessage }) {
  const { t, i18n } = useTranslation();
  const [date, setDate] = useState("");
  const inputRef = useRef(null);
  const native = isNativeApp();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const saveNative = async () => {
    const result = await scheduleReminder({
      id: notificationId(`${scenario.slug}|${date}`),
      title: `GovBot: ${scenario.title}`,
      body: t("native.notificationBody", { title: scenario.title }),
      at: reminderTime(date),
    });
    if (result.ok) onMessage(t("native.remindSet", { date }));
    else onMessage(t(NATIVE_REMIND_MESSAGES[result.reason] || "native.remindFailed"));
  };

  const save = () => {
    if (!date) return;
    if (native) {
      saveNative();
      return;
    }
    const description = [scenario.title, url, scenario.source_url].filter(Boolean).join("\n");
    downloadIcs(
      buildIcs({ title: `GovBot: ${scenario.title}`, date, description, url }),
      `govbot-${scenario.slug}.ics`
    );
  };

  return (
    <div className="reminder">
      <div className="reminder-field">
        <label htmlFor="reminder-date">{t("scenarios.remindDate")}</label>
        <input
          ref={inputRef}
          id="reminder-date"
          type="date"
          lang={i18n.language}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      <button type="button" className="ds-btn ds-btn--ghost" onClick={save} aria-disabled={!date}>
        <Icon name="calendar" size={18} />
        {native ? t("native.remindSave") : t("scenarios.remindSave")}
      </button>
    </div>
  );
}

/** End-of-topic actions: the ask button plus a "⋯" menu (share, copy link, remind). */
export default function TopicActions({ scenario }) {
  const { t } = useTranslation();
  const [reminderOpen, setReminderOpen] = useState(false);
  const [message, setMessage] = useState("");
  const url = `${window.location.origin}/scenarios/${scenario.slug}`;

  const share = async () => {
    hapticTap();
    const excerpt = stripMarkdown(scenario.body || "").slice(0, SHARE_EXCERPT_CHARS).trim();
    const result = await shareText({ title: scenario.title, text: `${scenario.title}\n${excerpt}…`, url });
    setMessage(result === "failed" ? t("native.shareFailed") : "");
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setMessage(t("r6.linkCopied"));
    } catch {
      // Clipboard blocked (permissions / insecure context): nothing was copied, say nothing.
    }
  };

  const items = [
    canShare() && { id: "share", icon: "share", label: t("native.share"), onSelect: share },
    { id: "copy", icon: "copy", label: t("r6.copyLink"), onSelect: copyLink },
    {
      id: "remind",
      icon: "calendar",
      label: t("scenarios.remind"),
      onSelect: () => {
        setMessage("");
        setReminderOpen(true);
      },
    },
  ].filter(Boolean);

  return (
    <div className="topic-actions">
      <div className="topic-actions-row">
        <AskButton question={t("scenarios.askPrefill", { title: scenario.title })}>
          <Icon name="chat" size={20} />
        </AskButton>
        <ActionMenu label={t("chat.moreActions")} items={items} align="start" />
      </div>
      {reminderOpen && <ReminderPanel scenario={scenario} url={url} onMessage={setMessage} />}
      <p className="reminder-help" role="status">{message}</p>
    </div>
  );
}
