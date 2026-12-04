// "Simple language" preference. The ReadingMenu writes it; chat reads it on every send.
export const PLAIN_KEY = "govbot.plainLanguage";

export function readPlain() {
  try {
    return localStorage.getItem(PLAIN_KEY) === "1";
  } catch {
    return false;
  }
}

export function savePlain(on) {
  try {
    localStorage.setItem(PLAIN_KEY, on ? "1" : "0");
  } catch {
    /* storage unavailable — the setting lasts for this page view only */
  }
}
