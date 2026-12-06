import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { adminApi } from "../../api/endpoints";
import Spinner from "../../components/Spinner";
import Modal from "../../components/Modal";
import { useConfirm } from "../../components/ConfirmDialog";
import MessageBubble from "../../components/MessageBubble";

export default function ConversationsPanel() {
  const { t, i18n } = useTranslation();
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    let active = true;
    setData(null);
    adminApi
      .conversations(page)
      .then(({ data }) => active && setData(data))
      .catch(() => active && setData({ results: [], count: 0 }));
    return () => {
      active = false;
    };
  }, [page]);

  const fmt = (iso) => new Date(iso).toLocaleString(i18n.language);

  if (!data) return <Spinner />;
  const rows = data.results ?? [];

  return (
    <section className="admin-card">
      <div className="admin-card-head">
        <h2>{t("admin.conversations")}</h2>
        <span className="count-badge">{data.count ?? rows.length}</span>
      </div>
      {rows.length === 0 ? (
        <p className="muted">{t("admin.noConversations")}</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("admin.user")}</th>
                <th>{t("admin.convTitle")}</th>
                <th>{t("admin.language")}</th>
                <th>{t("admin.messages")}</th>
                <th>{t("admin.updated")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr
                  key={c.id}
                  className="row-click"
                  role="button"
                  tabIndex={0}
                  onClick={() => setOpenId(c.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setOpenId(c.id);
                    }
                  }}
                >
                  <td>{c.user_email}</td>
                  <td>{c.title || t("admin.untitled")}</td>
                  <td>{c.language?.toUpperCase()}</td>
                  <td>{c.message_count}</td>
                  <td>{fmt(c.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(data.next || data.previous) && (
        <div className="pager">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={!data.previous}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            {t("common.back")}
          </button>
          <span className="muted">{page}</span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={!data.next}
            onClick={() => setPage((p) => p + 1)}
          >
            {t("common.next")}
          </button>
        </div>
      )}
      {openId != null && (
        <ConversationModal
          id={openId}
          onClose={() => setOpenId(null)}
          onDeleted={(id) => {
            setData((prev) =>
              prev
                ? { ...prev, results: (prev.results || []).filter((c) => c.id !== id) }
                : prev
            );
            setOpenId(null);
          }}
        />
      )}
    </section>
  );
}

function ConversationModal({ id, onClose, onDeleted }) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [conv, setConv] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    adminApi
      .conversation(id)
      .then(({ data }) => active && setConv(data))
      .catch(() => active && setConv({ messages: [] }));
    return () => {
      active = false;
    };
  }, [id]);

  const remove = async () => {
    if (!(await confirm({ message: t("admin.confirmDeleteConversation"), danger: true }))) return;
    setDeleting(true);
    try {
      await adminApi.deleteConversation(id);
      onDeleted?.(id);
    } catch {
      setDeleting(false);
    }
  };

  const footer = (
    <button type="button" className="btn btn-danger-ghost" onClick={remove} disabled={deleting}>
      {t("admin.deleteConversation")}
    </button>
  );

  return (
    <Modal title={conv?.title || t("admin.conversation")} onClose={onClose} wide footer={footer}>
      {!conv ? (
        <Spinner />
      ) : (
        <div className="admin-thread">
          {conv.messages.map((m) => (
            <div key={m.id} className="admin-thread-item">
              <MessageBubble role={m.role} content={m.content} sources={m.sources || []} />
              {m.feedback && (
                <span className={`fb-badge fb-${m.feedback.rating}`}>
                  {m.feedback.rating === "up" ? "👍" : "👎"}
                  {m.feedback.reason ? ` — ${m.feedback.reason}` : ""}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

// ---- C3: Usage statistics ----
