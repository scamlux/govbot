import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { adminApi } from "../../api/endpoints";
import { useAuth } from "../../auth/AuthContext";
import Spinner from "../../components/Spinner";
import { useConfirm } from "../../components/ConfirmDialog";

export default function UsersPanel() {
  const { t, i18n } = useTranslation();
  const confirm = useConfirm();
  const { user: me } = useAuth();
  const [users, setUsers] = useState(null);
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    adminApi.users().then(({ data }) => setUsers(data)).catch(() => setUsers([]));
  }, []);

  const patchUser = async (id, patch) => {
    setBusy(id);
    try {
      const { data } = await adminApi.updateUser(id, patch);
      setUsers((prev) => prev.map((u) => (u.id === id ? data : u)));
    } catch {
      /* ignore — row stays as-is */
    } finally {
      setBusy(null);
    }
  };

  const removeUser = async (u) => {
    if (!(await confirm({ message: t("admin.confirmDeleteUser", { email: u.email }), danger: true }))) return;
    setBusy(u.id);
    try {
      await adminApi.deleteUser(u.id);
      setUsers((prev) => prev.filter((x) => x.id !== u.id));
    } catch {
      /* ignore */
    } finally {
      setBusy(null);
    }
  };

  if (!users) return <Spinner />;

  return (
    <div className="admin-card">
      <div className="admin-card-head">
        <h2>{t("admin.users")}</h2>
        <span className="count-badge">{users.length}</span>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>{t("admin.user")}</th>
              <th>{t("admin.email")}</th>
              <th>{t("admin.role")}</th>
              <th>{t("admin.status")}</th>
              <th>{t("admin.lang")}</th>
              <th>{t("admin.conversations")}</th>
              <th>{t("admin.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const isSelf = me?.id === u.id;
              return (
                <tr key={u.id} className={u.is_active ? "" : "row-inactive"}>
                  <td>
                    <div className="cell-user">
                      <span className="avatar avatar-fallback sm">
                        {u.display_name?.[0]?.toUpperCase() || "U"}
                      </span>
                      {u.full_name || u.display_name}
                    </div>
                  </td>
                  <td className="muted">{u.email}</td>
                  <td>
                    <span className={u.is_staff ? "pill pill-staff" : "pill"}>
                      {u.is_staff ? t("admin.staff") : t("admin.member")}
                    </span>
                  </td>
                  <td>
                    <span className={u.is_active ? "pill pill-ok" : "pill pill-off"}>
                      {u.is_active ? t("admin.active") : t("admin.blocked")}
                    </span>
                  </td>
                  <td>{u.preferred_language?.toUpperCase()}</td>
                  <td>{u.conversation_count}</td>
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={isSelf || busy === u.id}
                        onClick={() => patchUser(u.id, { is_staff: !u.is_staff })}
                      >
                        {u.is_staff ? t("admin.demote") : t("admin.promote")}
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={isSelf || busy === u.id}
                        onClick={() => patchUser(u.id, { is_active: !u.is_active })}
                      >
                        {u.is_active ? t("admin.block") : t("admin.unblock")}
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-sm"
                        disabled={isSelf || busy === u.id}
                        onClick={() => removeUser(u)}
                      >
                        {t("common.delete")}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* --------------------------- Categories --------------------------- */
