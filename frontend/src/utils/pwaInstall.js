// Installed-app detection, read by AppDownloadCard (hidden once GovBot runs as an app).
// Imported at boot (main.jsx) so the `appinstalled` event is caught even before the lazy
// route chunks load. Nothing is sent anywhere: this is purely local browser state.

let installed = false;

if (typeof window !== "undefined") {
  window.addEventListener("appinstalled", () => {
    installed = true;
  });
}

/** True when the page already runs as an installed app (standalone / iOS home-screen launch). */
export function isStandalone() {
  if (typeof window === "undefined") return false;
  if (installed) return true;
  if (window.matchMedia?.("(display-mode: standalone)")?.matches) return true;
  return window.navigator?.standalone === true;
}

/** iPhone / iPad Safari: no APK there, only the Share-sheet "Add to Home Screen" route. */
export function isIos() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const iPadOs = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  return /iPad|iPhone|iPod/.test(ua) || iPadOs;
}
