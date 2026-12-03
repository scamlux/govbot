import { useTranslation } from "react-i18next";

import Icon from "./Icon";

/** A1 — short disclaimer that lives right above the chat input. */
export function AiDisclaimer() {
  const { t } = useTranslation();
  return (
    <p className="ai-disclaimer" role="note">
      <Icon name="info" size={14} /> {t("trust.disclaimer")}
    </p>
  );
}
