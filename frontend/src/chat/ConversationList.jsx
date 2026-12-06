import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import ActionMenu from "../components/ActionMenu";
import Icon from "../components/Icon";
import { groupConversations } from "./groupConversations";

/** Same breakpoint as the `.chat-sidebar` drawer rules in styles/r6.css. */
export const DRAWER_QUERY = "(max-width: 900px)";
export const CONVERSATIONS_ID = "chat-conversations";

function useIsDrawer() {
  const query = typeof window !== "undefined" ? window.matchMedia?.(DRAWER_QUERY) : null;
  const [isDrawer, setIsDrawer] = useState(Boolean(query?.matches));
  useEffect(() => {
    if (!query) return undefined;
    const onChange = (e) => setIsDrawer(e.matches);
    query.addEventListener?.("change", onChange);
    return () => query.removeEventListener?.("change", onChange);
  }, [query]);
  return isDrawer;
}

/** Sidebar: the one "New chat" button and the conversation list grouped by recency. */
export default function ConversationList({ conversations, activeId, open, onNew, onOpen, onDelete }) {
  const { t } = useTranslation();
  const groups = groupConversations(conversations);
  // QA-14 — a closed drawer is off-screen: keep it out of the tab order and the a11y tree.
  const hidden = useIsDrawer() && !open;

  return (
    <aside
      id={CONVERSATIONS_ID}
      className={open ? "chat-sidebar open" : "chat-sidebar"}
      aria-label={t("chat.conversations")}
      inert={hidden ? "" : undefined}
    >
      <button type="button" className="btn btn-primary btn-block" onClick={onNew}>
        <Icon name="plus" size={18} /> {t("chat.newChat")}
      </button>
      {groups.length === 0 && <p className="conv-empty">{t("chat.noConversations")}</p>}
      {groups.map((group) => (
        <section key={group.key} className="conv-group">
          <h2 className="sidebar-title">{t(group.labelKey)}</h2>
          <ul className="conv-list">
            {group.items.map((c) => (
              <li key={c.id} className={c.id === activeId ? "conv-item active" : "conv-item"}>
                <button
                  type="button"
                  className="conv-open"
                  aria-current={c.id === activeId ? "true" : undefined}
                  onClick={() => onOpen(c.id)}
                >
                  <span className="conv-title">{c.title || t("chat.newChat")}</span>
                </button>
                <ActionMenu
                  className="conv-menu"
                  label={`${t("chat.moreActions")}: ${c.title || t("chat.newChat")}`}
                  items={[
                    { id: "delete", label: t("common.delete"), danger: true, onSelect: () => onDelete(c.id) },
                  ]}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </aside>
  );
}
