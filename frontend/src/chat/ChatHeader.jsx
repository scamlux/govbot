import { useTranslation } from "react-i18next";

import ActionMenu from "../components/ActionMenu";
import Icon from "../components/Icon";
import { CONVERSATIONS_ID } from "./ConversationList";

/**
 * Chat toolbar: title plus a "⋯" menu (Export, Delete conversation). On narrow screens it
 * also holds the sidebar toggle and an icon-only "New chat" (the sidebar has the labelled one).
 */
export default function ChatHeader({
  title,
  isGuest,
  sidebarOpen,
  canExport,
  canDelete,
  onOpenSidebar,
  onNew,
  onExport,
  onDelete,
}) {
  const { t } = useTranslation();
  const items = [
    canExport && { id: "export", icon: "download", label: t("chat.export"), onSelect: onExport },
    canDelete && {
      id: "delete",
      icon: "x",
      label: t("chat.deleteChat"),
      onSelect: onDelete,
      danger: true,
    },
  ].filter(Boolean);

  return (
    <div className="chat-toolbar">
      {!isGuest && (
        <button
          type="button"
          className="btn btn-outline btn-sm chat-sidebar-toggle"
          aria-expanded={sidebarOpen}
          aria-controls={CONVERSATIONS_ID}
          aria-label={t("chat.conversations")}
          onClick={onOpenSidebar}
        >
          <Icon name="list" size={18} />
        </button>
      )}
      <span className="chat-toolbar-title">{title}</span>
      <div className="chat-toolbar-actions">
        {!isGuest && (
          <button
            type="button"
            className="btn btn-outline btn-sm chat-header-new"
            onClick={onNew}
            aria-label={t("chat.newChat")}
          >
            <Icon name="plus" size={18} />
          </button>
        )}
        {items.length > 0 && <ActionMenu label={t("chat.moreActions")} items={items} />}
      </div>
    </div>
  );
}
