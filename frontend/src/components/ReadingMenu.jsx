import { useState } from "react";
import { useTranslation } from "react-i18next";
import useDisclosure from "../hooks/useDisclosure";
import { applyA11y, readA11y, saveA11y } from "../theme/a11y";
import { FONT_SCALES, useTheme } from "../theme/ThemeContext";
import Icon from "./Icon";

const PLAIN_KEY = "govbot.plainLanguage";

function readPlain() {
  try {
    return localStorage.getItem(PLAIN_KEY) === "1";
  } catch {
    return false;
  }
}

function savePlain(on) {
  try {
    localStorage.setItem(PLAIN_KEY, on ? "1" : "0");
  } catch {
    /* storage unavailable — setting lasts for this page view only */
  }
}

function Switch({ label, checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className="ds-switch"
      onClick={() => onChange(!checked)}
    >
      <span>{label}</span>
      <span className="ds-switch-track" aria-hidden="true">
        <span className="ds-switch-thumb" />
      </span>
    </button>
  );
}

/** "Aa" panel: font size, high contrast, plain language. Self-contained. */
export default function ReadingMenu() {
  const { t } = useTranslation();
  const { font, set } = useTheme();
  const { open, toggle, rootRef, triggerRef, onKeyDown } = useDisclosure();
  const [contrast, setContrast] = useState(readA11y);
  const [plain, setPlain] = useState(readPlain);

  const changeContrast = (next) => {
    setContrast(next);
    applyA11y(next);
    saveA11y(next);
  };
  const changePlain = (next) => {
    setPlain(next);
    savePlain(next);
  };

  return (
    <div className="ds-menu-wrap" ref={rootRef}>
      <button
        type="button"
        ref={triggerRef}
        className="ds-btn ds-btn--icon ds-btn--ghost"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t("reading.label")}
        onClick={toggle}
      >
        <Icon name="text" size={20} />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={t("reading.label")}
          className="ds-menu ds-menu--end ds-reading"
          onKeyDown={onKeyDown}
        >
          <div className="ds-seg" role="group" aria-label={t("profile.fontSize")}>
            {FONT_SCALES.map((scale) => (
              <button
                key={scale}
                type="button"
                className={font === scale ? "ds-seg-btn active" : "ds-seg-btn"}
                aria-pressed={font === scale}
                onClick={() => set({ font: scale })}
              >
                {t(`profile.font_${scale}`)}
              </button>
            ))}
          </div>
          <Switch label={t("reading.contrast")} checked={contrast} onChange={changeContrast} />
          <Switch label={t("reading.plain")} checked={plain} onChange={changePlain} />
        </div>
      )}
    </div>
  );
}
