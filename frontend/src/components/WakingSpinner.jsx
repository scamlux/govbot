import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import Spinner from "./Spinner";

export const WAKING_DELAY_MS = 3000;

/** Full-page spinner that explains a cold backend start once the wait passes 3 s. */
export default function WakingSpinner() {
  const { t } = useTranslation();
  const [waking, setWaking] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setWaking(true), WAKING_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  return <Spinner full label={waking ? t("r6.serverWaking") : undefined} />;
}
