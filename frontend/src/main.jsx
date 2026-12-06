import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import "./i18n";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import { ConfirmProvider } from "./components/ConfirmDialog";
import { AuthProvider } from "./auth/AuthContext";
import { ConfigProvider } from "./config/ConfigContext";
import { ThemeProvider } from "./theme/ThemeContext";
import { registerServiceWorker } from "./registerSW";
import "./utils/pwaInstall"; // catches `appinstalled` at boot so AppDownloadCard can hide itself
import { applyA11y, readA11y } from "./theme/a11y";
import { installStaleChunkReload } from "./utils/staleChunk";
import "./styles/global.css";
import "./styles/upgrades.css";
import "./styles/studio.css";
import "./styles/r6.css";
import "./styles/clean.css";
import "./styles/civic-pages.css";
import "./styles/civic.css";
import "./styles/design.css";

// Round 4 — restore the low-vision mode before first paint.
applyA11y(readA11y());

// QA-15 — a tab left open across a deploy reloads once instead of crashing on old chunks.
installStaleChunkReload();

// B6 — light mode for slow / metered connections: drop decorative backgrounds and motion.
try {
  if (navigator.connection?.saveData) document.documentElement.setAttribute("data-lite", "");
} catch {
  /* Network Information API unavailable — nothing to do */
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary>
      {/* QA-18 — opt in to the v7 behaviour the console warned about on every page. */}
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ThemeProvider>
          <ConfigProvider>
            <AuthProvider>
              <ConfirmProvider>
                <App />
              </ConfirmProvider>
            </AuthProvider>
          </ConfigProvider>
        </ThemeProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
);

registerServiceWorker();
