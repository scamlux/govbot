/**
 * QA-15 — after a deploy, a tab opened on the previous build asks for lazy chunks whose
 * hashed names no longer exist, and the route crashes into the error boundary. Vite fires
 * `vite:preloadError` for exactly that; reload once to pick up the new build. The session
 * flag stops a reload loop if the chunk is missing for another reason.
 */
const FLAG = "govbot.chunkReloadAt";
const RETRY_AFTER_MS = 60_000;

export function shouldReloadForStaleChunk(now = Date.now(), storage = window.sessionStorage) {
  try {
    const last = Number(storage.getItem(FLAG) || 0);
    if (now - last < RETRY_AFTER_MS) return false;
    storage.setItem(FLAG, String(now));
    return true;
  } catch {
    return false; // storage blocked: let the error boundary show instead of looping
  }
}

export function installStaleChunkReload(target = window) {
  target.addEventListener("vite:preloadError", (event) => {
    if (!shouldReloadForStaleChunk()) return;
    event.preventDefault();
    target.location.reload();
  });
}
