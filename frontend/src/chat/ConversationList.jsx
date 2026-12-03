import { useTranslation } from "react-i18next";

import ActionMenu from "../components/ActionMenu";
import Icon from "../components/Icon";
import { groupConversations } from "./groupConversations";

/** Sidebar: the one "New chat" button and the conversation list grouped by recency. */
export default function ConversationList({ conversations, activeId, open, onNew, onOpen, onDelete }) {
  const { t } = useTranslation();
  const groups = groupConversations(conversations);

  return (
    <aside className={open ? "chat-sidebar open" : "chat-sidebar"} aria-label={t("chat.conversations")}>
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
