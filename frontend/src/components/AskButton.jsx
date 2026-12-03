import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { useAuth } from "../auth/AuthContext";
import { useConfig } from "../config/ConfigContext";
import { askAiTarget } from "../utils/pendingQuestion";

/**
 * The one ask CTA: label `cta.ask`, destination from `askAiTarget` (chat, or login that
 * keeps the question). Use it instead of a raw link to /chat.
 */
export default function AskButton({ question = "", className = "ds-btn ds-btn--primary", children }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { guest_chat: guestChat } = useConfig();

  const onClick = () => {
    const target = askAiTarget({ canChat: Boolean(user) || Boolean(guestChat), question });
    navigate(target.to, { state: target.state });
  };

  return (
    <button type="button" className={className} onClick={onClick}>
      {children}
      {t("cta.ask")}
    </button>
  );
}
