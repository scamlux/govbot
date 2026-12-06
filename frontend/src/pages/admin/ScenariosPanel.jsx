import { useEffect, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";

import { adminApi } from "../../api/endpoints";
import Spinner from "../../components/Spinner";
import Modal from "../../components/Modal";
import { useConfirm } from "../../components/ConfirmDialog";
import MultiLangField from "../../components/admin/MultiLangField";

import { EMPTY_TR, LANGS, STATUSES, AUDIENCES } from "./constants";

export default function ScenariosPanel({ prefill, onPrefillConsumed }) {
  const { t, i18n } = useTranslation();
  const confirm = useConfirm();
  const [items, setItems] = useState(null);
  const [categories, setCategories] = useState([]);
  const [editing, setEditing] = useState(null);
  const [history, setHistory] = useState(null);

  const load = useCallback(() => {
    adminApi.scenarios().then(({ data }) => setItems(data)).catch(() => setItems([]));
    adminApi.categories().then(({ data }) => setCategories(data)).catch(() => {});
  }, []);
  useEffect(load, [load]);

  // C2 — a catalog gap was clicked: open the create form prefilled with the question.
  useEffect(() => {
    if (prefill) setEditing("new");
  }, [prefill]);

  const remove = async (s) => {
    if (!(await confirm({ message: t("admin.confirmDeleteScenario"), danger: true }))) return;
    await adminApi.deleteScenario(s.id).catch(() => {});
    load();
  };

  // E1 — move a scenario through draft → review → published.
  const changeStatus = async (s, status) => {
    await adminApi.updateScenario(s.id, { status }).catch(() => {});
    load();
  };

  if (!items) return <Spinner />;

  return (
    <div className="admin-card">
      <div className="admin-card-head">
        <h2>{t("admin.scenarios")}</h2>
        <button
          className="btn btn-primary"
          onClick={() => setEditing("new")}
          disabled={categories.length === 0}
        >
          + {t("admin.newScenario")}
        </button>
      </div>

      <div className="admin-grid">
        {items.map((s) => (
          <div className="admin-item" key={s.id}>
            <div className="admin-item-main">
              <span className="admin-item-icon">📄</span>
              <div className="admin-item-text">
                <div className="admin-item-title">{s.title?.[i18n.language] || s.title?.en || s.slug}</div>
                <div className="admin-item-sub">
                  <span className="admin-item-meta">{s.category_slug} · {s.slug}</span>
                  {s.is_stale && s.is_published && <span className="pill pill-draft">{t("admin.stale")}</span>}
                </div>
              </div>
            </div>
            <div className="admin-item-actions">
              <label className="visually-hidden" htmlFor={`status-${s.id}`}>{t("admin.status")}</label>
              <select
                id={`status-${s.id}`}
                className="status-select"
                value={s.status || (s.is_published ? "published" : "draft")}
                onChange={(e) => changeStatus(s, e.target.value)}
              >
                {STATUSES.map((st) => (
                  <option key={st} value={st}>{t(`admin.status_${st}`)}</option>
                ))}
              </select>
              <button className="btn btn-ghost btn-sm" onClick={() => setEditing(s)}>{t("admin.edit")}</button>
              <button className="btn btn-ghost btn-sm" onClick={() => setHistory(s)}>
                {t("admin.history")}{s.revision_count ? ` (${s.revision_count})` : ""}
              </button>
              <button className="btn btn-danger-ghost btn-sm" onClick={() => remove(s)}>{t("admin.delete")}</button>
            </div>
          </div>
        ))}
        {items.length === 0 && <p className="muted">{t("admin.empty")}</p>}
      </div>

      {editing && (
        <ScenarioForm
          initial={editing === "new" ? null : editing}
          prefillTitle={editing === "new" ? prefill : null}
          categories={categories}
          onClose={() => {
            setEditing(null);
            onPrefillConsumed?.();
          }}
          onSaved={() => {
            setEditing(null);
            onPrefillConsumed?.();
            load();
          }}
        />
      )}
      {history && (
        <RevisionsModal
          scenario={history}
          onClose={() => setHistory(null)}
          onRestored={() => {
            setHistory(null);
            load();
          }}
        />
      )}
    </div>
  );
}

/* ---- E2 — revision history + restore ---- */

function RevisionsModal({ scenario, onClose, onRestored }) {
  const { t, i18n } = useTranslation();
  const confirm = useConfirm();
  const [revisions, setRevisions] = useState(null);

  useEffect(() => {
    adminApi
      .scenarioRevisions(scenario.id)
      .then(({ data }) => setRevisions(data))
      .catch(() => setRevisions([]));
  }, [scenario.id]);

  const restore = async (rev) => {
    if (!(await confirm({ message: `${t("admin.restore")}: ${new Date(rev.created_at).toLocaleString(i18n.language)}?` }))) return;
    await adminApi.restoreScenarioRevision(scenario.id, rev.id).catch(() => {});
    onRestored();
  };

  return (
    <Modal title={`${t("admin.history")}: ${scenario.slug}`} onClose={onClose}>
      {revisions === null ? (
        <Spinner />
      ) : revisions.length === 0 ? (
        <p className="muted">{t("admin.noRevisions")}</p>
      ) : (
        <ul className="revision-list">
          {revisions.map((rev) => (
            <li key={rev.id}>
              <span>
                <strong>{new Date(rev.created_at).toLocaleString(i18n.language)}</strong>
                {rev.author_email && <> · {rev.author_email}</>}
                {rev.note && <> · <em>{rev.note}</em></>}
                <br />
                <small className="muted">
                  {t(`admin.status_${rev.data?.status || "published"}`)}
                  {rev.data?.source_url && ` · ${rev.data.source_url}`}
                </small>
              </span>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => restore(rev)}>
                {t("admin.restore")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

function ScenarioForm({ initial, categories, onClose, onSaved, prefillTitle }) {
  const { t } = useTranslation();
  const [category, setCategory] = useState(initial?.category || categories[0]?.id || "");
  const [slug, setSlug] = useState(initial?.slug || "");
  const [order, setOrder] = useState(initial?.order ?? 0);
  // E1 — workflow status (published ⇔ visible); new scenarios start as drafts.
  const [status, setStatus] = useState(
    initial?.status || (initial ? (initial.is_published ? "published" : "draft") : "draft")
  );
  const [sourceUrl, setSourceUrl] = useState(initial?.source_url || "");
  const [verifiedAt, setVerifiedAt] = useState(initial?.verified_at || "");
  const [audience, setAudience] = useState(initial?.audience || []);
  // C1 — one checklist item per line, per language.
  const [checklist, setChecklist] = useState(() => {
    const src = initial?.checklist || {};
    return Object.fromEntries(LANGS.map((l) => [l, (src[l] || []).join("\n")]));
  });
  const [tags, setTags] = useState((initial?.tags || []).join(", "));
  const [title, setTitle] = useState(
    // C2 — when opened from a catalog gap, seed every language with the question text.
    initial?.title
      ? { ...EMPTY_TR, ...initial.title }
      : prefillTitle
        ? { uz: prefillTitle, ru: prefillTitle, en: prefillTitle }
        : { ...EMPTY_TR }
  );
  const [body, setBody] = useState({ ...EMPTY_TR, ...initial?.body });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const payload = {
      category: Number(category),
      slug,
      status,
      source_url: sourceUrl,
      verified_at: verifiedAt || null,
      audience,
      checklist: Object.fromEntries(
        LANGS.map((l) => [l, checklist[l].split("\n").map((x) => x.trim()).filter(Boolean)])
      ),
      tags: tags.split(",").map((x) => x.trim()).filter(Boolean),
      title,
      body,
    };
    // Order auto-increments within the category on create; only sent when editing.
    if (initial) payload.order = Number(order);
    try {
      if (initial) await adminApi.updateScenario(initial.id, payload);
      else await adminApi.createScenario(payload);
      onSaved();
    } catch (err) {
      const data = err?.response?.data;
      setError(
        data?.slug?.[0] ||
          data?.category?.[0] ||
          data?.source_url?.[0] ||
          (typeof data?.checklist === "object" ? JSON.stringify(data.checklist) : null) ||
          data?.detail ||
          t("admin.saveError")
      );
      setBusy(false);
    }
  };

  return (
    <Modal
      title={initial ? t("admin.editScenario") : t("admin.newScenario")}
      onClose={onClose}
      wide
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
            <span>{t("admin.category")}</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.name?.en || c.slug}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t("admin.slug")}</span>
            <input value={slug} onChange={(e) => setSlug(e.target.value)} required placeholder="passport-renewal" />
          </label>
          {initial && (
            <label className="field field-sm">
              <span>{t("admin.order")}</span>
              <input type="number" value={order} onChange={(e) => setOrder(e.target.value)} />
            </label>
          )}
        </div>

        <div className="form-row">
          <label className="field">
            <span>{t("admin.tags")}</span>
            <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="passport, biometric" />
          </label>
          <label className="field">
            <span>{t("admin.status")}</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              {STATUSES.map((st) => (
                <option key={st} value={st}>{t(`admin.status_${st}`)}</option>
              ))}
            </select>
          </label>
        </div>

        {/* A3 — official source + when an editor last checked the content against it */}
        <div className="form-row">
          <label className="field">
            <span>{t("scenarios.source")} (URL)</span>
            <input
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://my.gov.uz/…"
            />
          </label>
          <label className="field field-sm">
            <span>{t("admin.verifiedAt")}</span>
            <input type="date" value={verifiedAt || ""} onChange={(e) => setVerifiedAt(e.target.value)} />
          </label>
        </div>

        {/* B3 — audience */}
        <fieldset className="field">
          <legend>{t("admin.audience")}</legend>
          <div className="seg">
            {AUDIENCES.map((a) => (
              <label key={a} className="toggle">
                <input
                  type="checkbox"
                  checked={audience.includes(a)}
                  onChange={(e) =>
                    setAudience((prev) => (e.target.checked ? [...prev, a] : prev.filter((x) => x !== a)))
                  }
                />
                <span>{t(`roles.${a}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <MultiLangField label={t("admin.scenarioTitle")} value={title} onChange={setTitle} />
        <MultiLangField label={t("admin.body")} value={body} onChange={setBody} textarea rows={10} />
        <MultiLangField
          label={t("admin.checklist")}
          value={checklist}
          onChange={setChecklist}
          textarea
          rows={5}
        />
        {error && <p className="form-error">{error}</p>}
      </form>
    </Modal>
  );
}


// ---- C3: Conversations viewer ----
