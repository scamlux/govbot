import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import ru from "./ru.json";

// Dead-key guard: every UI string in the locale files must be referenced from source.
// Keys are matched by their literal dotted path; a plural suffix is stripped first.
// Families below are built dynamically (template keys), so they are allowed by prefix.
const ALLOWED_PREFIXES = [
  "admin.", // admin panel builds many keys from status / type codes
  "native.", // Capacitor bridge messages, looked up by event name
  "errors.", // API error codes map to keys at runtime
  "meta.", // document titles resolved by route key
  "profile.font_", // ReadingMenu: `profile.font_${scale}`
  "roles.", // audience chips: `roles.${audience}`
  "chat.suggestion", // AskBox: `chat.suggestion${n}`
  "civic.guide.ph", // How page phone mock-ups: `civic.guide.${line.key}`
  "civic.guide.g", // How page steps: `civic.guide.${key}` / `${key}Text`
  "civic.about.", // How page stages, principles, roadmap: `civic.about.${key}`
  "help.", // HelpContacts lines: `help.${line.key}`
  "privacy.store", // Privacy page list: `privacy.${key}`
];
const PLURAL_RE = /_(zero|one|two|few|many|other)$/;
const SRC = join(__dirname, "..");

function flatten(obj, prefix = "", out = []) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object") flatten(v, key, out);
    else out.push(key);
  }
  return out;
}

function sources(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name !== "i18n" && name !== "test") sources(full, acc);
    } else if (/\.(jsx?|mjs)$/.test(name) && !/\.test\./.test(name)) {
      acc.push(readFileSync(full, "utf8"));
    }
  }
  return acc;
}

describe("i18n keys", () => {
  it("are all referenced from source (no dead strings)", () => {
    const code = sources(SRC).join("\n");
    const unused = flatten(ru)
      .map((k) => k.replace(PLURAL_RE, ""))
      .filter((k, i, arr) => arr.indexOf(k) === i)
      .filter((k) => !ALLOWED_PREFIXES.some((p) => k.startsWith(p)))
      .filter((k) => !code.includes(k));
    expect(unused).toEqual([]);
  });
});
