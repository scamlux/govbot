import { useEffect, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";

import { adminApi } from "../../api/endpoints";
import Spinner from "../../components/Spinner";
import Modal from "../../components/Modal";
import { useConfirm } from "../../components/ConfirmDialog";
import MultiLangField from "../../components/admin/MultiLangField";

import { EMPTY_TR } from "./constants";

export default function CategoriesPanel() {
  const { t, i18n } = useTranslation();
  const confirm = useConfirm();
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(null); // object or "new" or null

  const load = useCallback(() => {
    adminApi.categories().then(({ data }) => setItems(data)).catch(() => setItems([]));
  }, []);
  useEffect(load, [load]);

  const remove = async (cat) => {
    if (!(await confirm({ message: t("admin.confirmDeleteCategory"), danger: true }))) return;
    await adminApi.deleteCategory(cat.id).catch(() => {});
    load();
  };

  if (!items) return <Spinner />;

  return (
    <div className="admin-card">
      <div className="admin-card-head">
        <h2>{t("admin.categories")}</h2>
        <button className="btn btn-primary" onClick={() => setEditing("new")}>
          + {t("admin.newCategory")}
        </button>
      </div>

      <div className="admin-grid">
        {items.map((c) => (
          <div className="admin-item" key={c.id}>
            <div className="admin-item-main">
              <span className="admin-item-icon">{c.icon || "📁"}</span>
              <div className="admin-item-text">
                <div className="admin-item-title">{c.name?.[i18n.language] || c.name?.en || c.slug}</div>
                <div className="admin-item-sub">
                  <span className="admin-item-meta">{c.slug} · {c.scenario_count} {t("admin.scenarios").toLowerCase()}</span>
                </div>
              </div>
            </div>
            <div className="admin-item-actions">
              <button className="btn btn-ghost btn-sm" onClick={() => setEditing(c)}>{t("admin.edit")}</button>
              <button className="btn btn-danger-ghost btn-sm" onClick={() => remove(c)}>{t("admin.delete")}</button>
            </div>
          </div>
        ))}
        {items.length === 0 && <p className="muted">{t("admin.empty")}</p>}
      </div>

      {editing && (
        <CategoryForm
          initial={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function CategoryForm({ initial, onClose, onSaved }) {
  const { t } = useTranslation();
  const [slug, setSlug] = useState(initial?.slug || "");
  const [icon, setIcon] = useState(initial?.icon || "");
  const [order, setOrder] = useState(initial?.order ?? 0);
  const [name, setName] = useState({ ...EMPTY_TR, ...initial?.name });
  const [description, setDescription] = useState({ ...EMPTY_TR, ...initial?.description });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    // Order auto-increments on the server when creating; only sent when editing.
    const payload = { slug, icon, name, description };
    if (initial) payload.order = Number(order);
    try {
      if (initial) await adminApi.updateCategory(initial.id, payload);
      else await adminApi.createCategory(payload);
      onSaved();
    } catch (err) {
      const data = err?.response?.data;
      setError(data?.slug?.[0] || data?.detail || t("admin.saveError"));
      setBusy(false);
    }
  };

  return (
    <Modal
      title={initial ? t("admin.editCategory") : t("admin.newCategory")}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>{t("admin.cancel")}</button>
          <button className="btn btn-primary" onClick={submit} disabled={busy}>
            {busy ? "…" : t("admin.save")}
          </button>
        </>
      }
    >
      <form className="admin-form" onSubmit={submit}>
        <div className="form-row">
          <label className="field">
            <span>{t("admin.slug")}</span>
            <input value={slug} onChange={(e) => setSlug(e.target.value)} required placeholder="passport-services" />
          </label>
          <label className="field field-sm">
            <span>{t("admin.icon")}</span>
            <input value={icon} onChange={(e) => setIcon(e.target.value)} placeholder="🛂" />
          </label>
          {initial && (
            <label className="field field-sm">
              <span>{t("admin.order")}</span>
              <input type="number" value={order} onChange={(e) => setOrder(e.target.value)} />
            </label>
          )}
        </div>
        <MultiLangField label={t("admin.name")} value={name} onChange={setName} />
        <MultiLangField label={t("admin.description")} value={description} onChange={setDescription} textarea rows={3} />
        {error && <p className="form-error">{error}</p>}
      </form>
    </Modal>
  );
}

/* --------------------------- Scenarios --------------------------- */
