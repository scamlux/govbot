import { useEffect, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";

import { adminApi } from "../../api/endpoints";
import Spinner from "../../components/Spinner";
import Modal from "../../components/Modal";
import { useConfirm } from "../../components/ConfirmDialog";

import { LANGS } from "./constants";

export default function KnowledgePanel() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [items, setItems] = useState(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(() => {
    adminApi
      .kbSources()
      .then(({ data }) => setItems(Array.isArray(data) ? data : data.results || []))
      .catch(() => setItems([]));
  }, []);
  useEffect(load, [load]);

  const remove = async (s) => {
    if (!(await confirm({ message: `${t("admin.delete")}: ${s.title || s.url || s.id}?`, danger: true }))) return;
    await adminApi.deleteKbSource(s.id).catch(() => {});
    load();
  };
  const reindex = async (s) => {
    await adminApi.reindexKbSource(s.id).catch(() => {});
    load();
  };

  if (!items) return <Spinner />;

  return (
    <div className="admin-card">
      <div className="admin-card-head">
        <h2>{t("admin.knowledge")}</h2>
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
          + {t("admin.kbAdd")}
        </button>
      </div>
      <p className="muted">{t("admin.kbIndexHint")}</p>
      <div className="table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("admin.name")}</th>
              <th>{t("admin.kbType")}</th>
              <th>{t("admin.status")}</th>
              <th>{t("admin.kbChunks")}</th>
              <th>{t("admin.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((s) => (
              <tr key={s.id}>
                <td>
                  <strong>{s.title || s.original_filename || s.url || `#${s.id}`}</strong>
                  {s.url && (
                    <div>
                      <a href={s.url} target="_blank" rel="noopener noreferrer">{s.url}</a>
                    </div>
                  )}
                  {s.error && <div className="form-error">{s.error}</div>}
                </td>
                <td>{s.source_type}</td>
                <td><span className={s.status === "failed" ? "pill pill-draft" : "pill"}>{s.status}</span></td>
                <td>{s.chunk_count}</td>
                <td className="row-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => reindex(s)}>
                    {t("admin.kbReindex")}
                  </button>
                  <button type="button" className="btn btn-danger-ghost btn-sm" onClick={() => remove(s)}>
                    {t("admin.delete")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {items.length === 0 && <p className="muted">{t("admin.kbEmpty")}</p>}
      {adding && (
        <KnowledgeForm
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            load();
          }}
        />
      )}
    </div>
  );
}

function KnowledgeForm({ onClose, onSaved }) {
  const { t } = useTranslation();
  const [kind, setKind] = useState("url");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [language, setLanguage] = useState("auto");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const fileType = (name) => {
    const ext = (name || "").toLowerCase().split(".").pop();
    return ["pdf", "docx", "md"].includes(ext) ? ext : "txt";
  };

  const submit = async (e) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (kind === "file") {
        const form = new FormData();
        form.append("source_type", fileType(file?.name));
        form.append("title", title);
        form.append("language", language);
        if (file) form.append("upload", file);
        await adminApi.uploadKbFile(form);
      } else {
        await adminApi.createKbSource({
          source_type: kind === "url" ? "url" : "paste",
          title,
          url: kind === "url" ? url : "",
          raw_text: kind === "paste" ? text : "",
          language,
        });
      }
      onSaved();
    } catch (err) {
      const data = err?.response?.data || {};
      setError(data.url?.[0] || data.raw_text?.[0] || data.upload?.[0] || data.detail || t("admin.saveError"));
      setBusy(false);
    }
  };

  return (
    <Modal
      title={t("admin.kbAdd")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t("admin.cancel")}</button>
          <button type="button" className="btn btn-primary" onClick={submit} disabled={busy}>
            {busy ? "…" : t("admin.save")}
          </button>
        </>
      }
    >
      <form className="admin-form" onSubmit={submit}>
        <fieldset className="field">
          <legend>{t("admin.kbType")}</legend>
          <div className="seg">
            {[
              ["url", t("admin.kbUrl")],
              ["paste", t("admin.kbPaste")],
              ["file", t("admin.kbFile")],
            ].map(([value, label]) => (
              <label key={value} className="toggle">
                <input type="radio" name="kb-kind" value={value} checked={kind === value} onChange={() => setKind(value)} />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="field">
          <span>{t("admin.name")}</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        {kind === "url" && (
          <label className="field">
            <span>URL</span>
            <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} required placeholder="https://" />
          </label>
        )}
        {kind === "paste" && (
          <label className="field">
            <span>{t("admin.kbPaste")}</span>
            <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} required />
          </label>
        )}
        {kind === "file" && (
          <label className="field">
            <span>{t("admin.kbFile")} (PDF, DOCX, TXT, MD)</span>
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              required
            />
          </label>
        )}
        <label className="field">
          <span>{t("admin.language")}</span>
          <select value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="auto">auto</option>
            {LANGS.map((l) => (
              <option key={l} value={l}>{l.toUpperCase()}</option>
            ))}
          </select>
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}

/* ---------------------------- Analytics --------------------------- */
