# GovBot frontend inventory — Chat product, account, admin

Source: `frontend/src` (worktree `legal-corpus-kb`), read 2026-12-02. RU strings from `i18n/ru.json`.
Files read in full: `pages/Chat.jsx`, `pages/Embed.jsx`, `pages/Profile.jsx`, `pages/Admin.jsx`,
`components/{MessageBubble,RelatedQuestions,AiNotice,HelpContacts,ConfirmDialog,Modal,PasswordField,
GridSpinner,Spinner,ErrorBoundary,OfflineBanner,ShareButton,Navbar,HeaderTools,Footer,LanguageSwitcher,
CommandPalette}.jsx`, `components/admin/MultiLangField.jsx`, `hooks/{useSpeechInput,useSpeechOutput,
usePwaInstall}.js`, `utils/{exportConversation,pwaInstall,pendingQuestion}.js`, `theme/{ThemeContext.jsx,a11y.js}`,
`main.jsx`, `App.jsx`, `api/endpoints.js`, `api/client.js`, `config/ConfigContext.jsx`, `auth/*`.

Legend for Condition column: **auth** = signed-in user; **guest** = `<Chat guest />` (only when
`GET /api/config/` returns `guest_chat: true`); **embed** = `/embed` iframe (always guest);
**flag** = backend config flag; **device** = browser API support; **state** = runtime state.

---

## Global chrome visible on /chat (Navbar + banners)

Purpose: site header shared by all routes except `/embed`; on `/chat` the footer is hidden
(`App.jsx`: `{!isChat && <Footer />}`), so hotlines 112/1173/1242 are NOT in the chat footer.

### Header (`components/Navbar.jsx`, `components/HeaderTools.jsx`)

| # | Element | Text / icon (RU) | i18n key | On click / why | Condition |
|---|---|---|---|---|---|
| 1 | link | logo mark + "GovBot" | `brand` | → `/` | always |
| 2 | link | "Каталог" | `nav.scenarios` | → `/scenarios` | always |
| 3 | link | "ИИ-чат" | `nav.chat` | → `/chat` | always |
| 4 | link | "О проекте" | `nav.about` | → `/about` | always |
| 5 | link | "Инструкция" | `nav.guide` | → `/guide` | always |
| 6 | link | "Админ" | `nav.admin` | → `/admin` | `user.is_staff` |
| 7 | link (tel:) | phone icon + "1242" | `gov.hotline` ("Линия поддержки 1242") | dials my.gov.uz support | always |
| 8 | toggle | eye icon | `gov.a11yLabel` ("Режим для слабовидящих") | sets `html[data-a11y=high]`: forces XL font, high contrast, underlined links; persisted `govbot.a11y` | always |
| 9 | button | search icon | `nav.searchHint` ("Поиск тем (Ctrl+K)") | opens CommandPalette (also Ctrl/⌘+K) | always |
| 10 | 3 buttons (group) | "UZ" / "RU" / "EN" | `common.language` (group label) | `i18n.changeLanguage`; if auth → `PATCH /auth/me {preferred_language}` | always (desktop `.nav-lang`; duplicated inside mobile drawer) |
| 11 | link | avatar initial | `nav.profile` | → `/profile` | auth |
| 12 | button | "Выйти" | `nav.logout` | `POST /auth/logout/` (fire-and-forget), clear token, → `/` | auth (desktop; duplicated in mobile drawer) |
| 13 | link | "Войти" | `nav.login` | → `/login` | not auth |
| 14 | button | burger (3 bars) | `nav.menu` | opens mobile drawer with links + language + login/logout | mobile only (CSS) |

### Global banners (`App.jsx`, `components/OfflineBanner.jsx`)

| # | Element | Text (RU) | i18n key | Why | Condition |
|---|---|---|---|---|---|
| 1 | link (skip) | "Перейти к основному содержимому" | `common.skipToContent` | a11y skip link, first focusable | always (visually hidden until focus) |
| 2 | text banner | "Вы офлайн — показываем сохранённое содержимое." | `common.offline` | `navigator.onLine === false` / `offline` event | device/state: offline |
| 3 | dialog | CommandPalette: input "Найдите тему или спросите ИИ…", option "Спросить ИИ: «{{q}}»", hint "↑↓ выбор · Enter — открыть · Esc — закрыть" | `palette.placeholder`, `palette.ask`, `palette.hint`, `palette.empty` | search catalog (debounced 300ms), last option sends query to chat prefill via `askAiTarget` (login detour if not auth and no guest flag) | opened via Ctrl+K / header button |

### Save-Data lite mode (`main.jsx`, `styles/upgrades.css`)
Not a control. If `navigator.connection?.saveData` is true at boot, `html[data-lite]` is set: chat background
image dropped, all animations/transitions disabled. Network Information API: Chromium only; Safari/Firefox never trigger it.

### Theme attributes applied at boot (`theme/ThemeContext.jsx`)
`data-accent` (6 values), `data-font` (`s|m|l|xl`), `data-chat-bg` (5 values), `data-theme=light` always.
Stored in `localStorage govbot.appearance`. Edited only on `/profile` (see below).

---

## /chat — `pages/Chat.jsx` (authenticated)

Purpose: streaming AI chat with persisted conversations; sidebar list; per-answer trust/feedback tools.
Route guard (`App.jsx ChatRoute`): spinner while auth/config load → `<Chat guest />` if no user and `guest_chat` flag → else `ProtectedRoute` (redirect `/login` with `state.from`).

### Region 0 — Onboarding modal (`components/AiNotice.jsx AiOnboarding`)

| # | Element | Text (RU) | i18n key | Why | Condition |
|---|---|---|---|---|---|
| 1 | modal title | "Прежде чем начать" | `trust.onboardTitle` | 3-step first-run notice (GOV.UK Chat pattern) | shown once per browser (`localStorage govbot.onboarded.v1` absent); also in guest and embed |
| 2 | text step 1 | "Что делает GovBot" / "Объясняет госуслуги Узбекистана простым языком и даёт ссылку на официальный источник." | `trust.onboard1Title/Body` | purpose | — |
| 3 | text step 2 | "Важное — перепроверяйте" / "ИИ может ошибаться. Пошлины, сроки и списки документов меняются — уточняйте их в ведомстве или на my.gov.uz, прежде чем действовать." | `trust.onboard2Title/Body` | limits | — |
| 4 | text step 3 | "Ваши данные" / "Не вводите номера паспорта, ПИНФЛ, карт и телефонов. GovBot маскирует их перед отправкой вопроса ИИ-провайдеру, но безопаснее их не указывать." | `trust.onboard3Title/Body` | privacy | — |
| 5 | button (footer) | "Понятно" | `trust.onboardAccept` | writes flag, closes | — |
| 6 | button | "×" | `common.close` | same as accept (onClose=accept); Esc / backdrop click also accept | — |

### Region 1 — Sidebar (`<aside class="chat-sidebar">`)

| # | Element | Text (RU) | i18n key | Why | Condition |
|---|---|---|---|---|---|
| 1 | button (primary, block) | "+ Новый чат" | `chat.newChat` | aborts stream, clears `activeId`, messages, input, related chips; closes drawer | auth only (whole sidebar hidden for guest) |
| 2 | heading | "Диалоги" | `chat.conversations` | — | auth |
| 3 | text (empty) | "Пока нет диалогов" | `chat.noConversations` | empty state | auth, no conversations |
| 4 | button per item | conversation title (server auto-title) or "Новый чат" fallback | `chat.newChat` (fallback) | opens conversation (`GET /conversations/{id}/`), closes drawer | auth |
| 5 | button per item | "×" (aria: "Удалить: {title}") | `common.delete` | `useConfirm` → "Удалить этот диалог?" (`chat.deleteConfirm`) → `DELETE /conversations/{id}/`; if active → new chat | auth |

No rename, no pin, no search inside the conversation list. Sidebar is an off-canvas drawer on mobile
(`sidebarOpen` + backdrop); on desktop it is always visible via CSS.

### Region 2 — Chat toolbar (`.chat-toolbar`)

| # | Element | Text (RU) | i18n key | Why | Condition |
|---|---|---|---|---|---|
| 1 | button | list icon + "Диалоги" | `chat.conversations` | opens sidebar drawer (`aria-expanded`) | auth; visually mobile-only via CSS |
| 2 | text | active conversation title / "Новый чат" / "Гостевой режим" | `chat.newChat`, `chat.guestTitle` | context | always |
| 3 | button | plus icon + "Новый чат" | `chat.newChat` | same as sidebar #1 — duplicate | auth AND `activeId` set |
| 4 | button | download icon + "Экспорт чата" | `chat.export` | client-side Markdown download (`utils/exportConversation.js`): `# title`, `## Вы` / `## GovBot` per message (`r6.exportYou/exportBot`), "**Источники:**" list with `/scenarios/{slug}` + source_url | enabled when `messages.length > 0 && !sending`; shown for guest too |

### Region 3 — Notices above the message log

| # | Element | Text (RU) | i18n key | Why | Condition |
|---|---|---|---|---|---|
| 1 | status banner | info icon + "ИИ сейчас временно недоступен. Ответы даются по готовому каталогу и могут быть неполными." | `r6.degradedBanner` | tells user the LLM is down | flag `ai_mode === "degraded"` OR state `degradedSeen` (a stream emitted `status {degraded:true}`); sticky until page reload |
| 2 | note banner | "Вы в гостевом режиме. Ничего не сохраняется — войдите, чтобы сохранять диалоги." | `chat.guestNote` | guest explanation | guest AND NOT embed |
| 3 | link button | "Войти и сохранять" | `chat.guestSignIn` | → `/login` with `state.from=/chat` | guest AND NOT embed |

### Region 4 — Message log (`.chat-messages`, `role=log aria-live=polite`)

Empty state (no messages, not streaming):

| # | Element | Text (RU) | i18n key | Why | Condition |
|---|---|---|---|---|---|
| 1 | heading | "Чем могу помочь сегодня?" | `chat.emptyTitle` | — | empty |
| 2 | text | "Спросите что угодно о госуслугах в Узбекистане." | `chat.emptySubtitle` | — | empty |
| 3 | chip | "Как заменить паспорт?" | `chat.suggestion1` | sends immediately | empty |
| 4 | chip | "Как зарегистрировать бизнес?" | `chat.suggestion2` | sends immediately | empty |
| 5 | chip | "Что нужно для туристической визы?" | `chat.suggestion3` | sends immediately | empty |

Loading a conversation: `<Spinner />` ("Загрузка…", `common.loading`).

Per message: `<MessageBubble>` (see component section). Streaming bubble: `pending` with partial text and
blinking "▋" cursor, typing dots before first delta.

After the last reply, when not streaming: `<RelatedQuestions>` (see component section).

Error / stop outcomes committed as bubbles (`Chat.jsx send()` catch):

| Outcome | Bubble kind | Text (RU) | i18n key |
|---|---|---|---|
| user pressed stop | plain assistant bubble (string id) | partial text + "_Ответ остановлен._" | `chat.stopped` |
| HTTP 429 | `kind:"error"` notice | title "Не удалось получить ответ" + "Слишком много вопросов за короткое время. Подождите немного и попробуйте снова." | `r6.errorTitle`, `chat.rateLimited` |
| any other failure (incl. **402 plan_limit**, 5xx, network) | `kind:"error"` notice | "Не удалось получить ответ" + "Произошла ошибка соединения. Ваш вопрос сохранён." | `r6.errorTitle`, `r6.errorBody` |
| stream finished with `status.degraded` | `kind:"degraded"` notice, `model:"fallback"` | "Ответ из готового каталога" + server fallback text + catalog source chips | `r6.degradedTitle` |

Both notice kinds get a **"Повторить"** (`r6.retry`) button only when they are the last message and
nothing is sending; it removes the failed reply and resends the previous user question.

### Region 5 — Composer (`.chat-composer`)

| # | Element | Text / icon (RU) | i18n key | Why | Condition |
|---|---|---|---|---|---|
| 1 | checkbox toggle | "Простой язык" | `chat.plainLanguage` | sends `plain:true` with every message (R5 simple-language style); persisted `localStorage govbot.plainLanguage` | always (auth, guest, embed). Hint key `chat.plainLanguageHint` ("Короткие фразы и пошаговые инструкции") exists but is **never rendered** |
| 2 | badge (text) | "UZ" / "RU" / "EN" | — (`i18n.language.toUpperCase()`) | language indicator; not clickable — change via header switcher | always |
| 3 | textarea | placeholder "Спросите…" | `chat.placeholder` | auto-grows to 160px; Enter sends, Shift+Enter newline; `maxLength` 4000 | always |
| 4 | text counter | "{n}/4000" | — | appears when > 80% of 4000 chars | state: near limit |
| 5 | button | "🎤" (aria "Голосовой ввод") | `chat.voiceInput` | Web Speech `SpeechRecognition` one-shot dictation, appends transcript to input; `aria-pressed` while listening | device: `window.SpeechRecognition || webkitSpeechRecognition` (Chrome/Edge/Safari; not Firefox) |
| 6a | button (submit) | "↑" (aria "Отправить") | `common.send` | sends | not sending; disabled when input blank |
| 6b | button | "■" (aria "Остановить ответ") | `chat.stopAnswer` | `AbortController.abort()` → keeps partial text, appends "Ответ остановлен." | state: sending (replaces send button) |
| 7 | note | "ⓘ GovBot — ИИ-помощник, а не государственный орган. Ответы могут быть неточными или устаревшими. Важные детали уточняйте в ответственном ведомстве." | `trust.disclaimer` | permanent disclaimer under input (`AiDisclaimer`) | always |

Prefill: `location.state.prefill` or `sessionStorage govbot.pendingQuestion` (set by Landing hero /
palette / ScenarioDetail "Ask AI" when a login detour was needed) fills the textarea once.

### Interactive-control count — one normal authenticated turn (desktop, Chrome, one grounded answer with 2 source chips, TTS voice available, Web Share available)

| Area | Controls | Detail |
|---|---|---|
| Site header | 14 | logo, 4 nav links, hotline 1242, a11y toggle, search, UZ/RU/EN (3), avatar, logout |
| Chat toolbar | 3 | Диалоги (drawer toggle), Новый чат, Экспорт чата |
| Sidebar | 1 + 2/conv | Новый чат (duplicate), open + × per conversation |
| Composer | 4 | Простой язык toggle, textarea, 🎤, ↑/■ |
| Under one assistant bubble | 4 + 2/chip | 🔊 read-aloud, share, 👍, 👎, then (link + ↗) per source chip; + textarea + "Отправить" once 👎 is pressed; + 3 hotline tel: links after 👎 |
| Related-question chips | up to 3 | — |
| **Total in view (excl. sidebar items)** | **≈ 32** | 14 header + 3 toolbar + 4 composer + 8 bubble (4 + 2×2 chips) + 3 related |
| Per-answer controls alone | 8 (+ up to 3 chips, + 2 after 👎, + 3 tel after 👎) | |

---

## /chat (guest) — `<Chat guest />` and /embed — `pages/Embed.jsx`

Purpose: stateless chat when `guest_chat` flag is on; `/embed` is the same without site chrome, loaded by `public/widget.js` in an iframe.

Differences vs authenticated:

| Aspect | Guest (`/chat`, no user) | Embed (`/embed`) |
|---|---|---|
| Sidebar, conv list, "Новый чат" buttons | hidden | hidden |
| Toolbar title | "Гостевой режим" (`chat.guestTitle`) | same |
| Export button | shown (works on local thread) | shown |
| Guest banner + "Войти и сохранять" | shown | **hidden** (`!embedded`) |
| Onboarding modal | shown once | shown once (per iframe origin storage) |
| Transport | `POST /api/chat/guest/stream/` with last 10 turns as `history`; IP-throttled | same |
| 👍/👎, "ungrounded" note | **hidden** — require numeric persisted `messageId` (guest ids are strings) | hidden |
| Read-aloud, share, source chips, "answered in", related chips, plain toggle, mic, stop | shown | shown |
| Degraded banner | shown | shown |
| Header/nav/footer | site header shown; footer hidden (isChat) | none; `App.jsx` renders only `<Embed/>` |
| Guest chat off on backend | route falls to `ProtectedRoute` → `/login` | fallback card: "GovBot", "Госуслуги, документы, налоги, визы — спросите на своём языке." (`landing.heroSubtitle`), button "Спросить ИИ ↗" (`landing.ctaChat`) to site, disclaimer |
| Language | header switcher | host page `?lang=` wins (AuthContext skips profile language on `/embed`) |

Guest-limit messaging ("3 ta savol"): **not shown inside the chat at all**. The only mentions are on
Landing ("3 вопроса — без регистрации, бесплатно", `civic.landing.free`) and Guide ("Первые три
вопроса — без регистрации.", `civic.guide.leadFree`), both gated by `!user && guest_chat`. Backend
guest throttles are `GUEST_THROTTLE_BURST` 3/min and `GUEST_THROTTLE_SUSTAINED` 10/day; when hit the
chat shows the generic 429 text `chat.rateLimited` with no remaining-count or "sign in to continue" CTA.

---

## Component: `components/MessageBubble.jsx`

Purpose: renders one message; assistant bubbles carry trust signals, feedback and media tools.

Visual order inside an assistant bubble: author row → body → "answered in" note → ungrounded note → sources → footer (feedback → hotline hand-off).

| # | Element | Text / icon (RU) | i18n key | Why | Condition |
|---|---|---|---|---|---|
| 1 | text | "Вы" / "GovBot" | `chat.you` / `chat.assistant` | author label | always |
| 2 | button | "🔊" (aria "Прочитать вслух") / "■" (aria "Остановить чтение") | `chat.readAloud` / `chat.stopReading` | Web Speech TTS; strips markdown (`toSpeakable`); `synth.cancel()` on unmount | `isRealAnswer` (assistant, not pending, model ∉ {mock, catalog, fallback}) AND device: `speechSynthesis` has a voice whose `lang` starts with `uz`/`ru`/`en` → **uz voices are rare, so hidden for most Uzbek answers** |
| 3 | button | share icon (aria "Поделиться") | `native.share`; failure text "Не удалось поделиться" `native.shareFailed` | Capacitor Share plugin or `navigator.share({title:"GovBot", text: content + "\n\n— GovBot", url: origin})` | `isRealAnswer` AND device: native app or `navigator.share` (Safari, Chrome on Android/Win/macOS; not Firefox desktop) |
| 4 | markdown body | answer text; "▋" cursor while streaming; typing dots (aria "Загрузка…") before first token | `common.loading` | — | — |
| 5 | note | "Ответ на языке: Русский" | `chat.answeredIn` (`{{lang}}` from `LANG_NAMES` map O'zbekcha/Русский/English) | A7 auto-detected reply language ≠ UI language | assistant AND `language && uiLanguage && language !== uiLanguage` |
| 6 | note | "В каталоге не нашлось проверенного материала по этому вопросу. Считайте ответ лишь общей ориентацией." | `trust.ungrounded` | A6 no retrieval hits | `isRealAnswer` AND no sources AND numeric `messageId` (persisted; so **never for guests or still-streaming**) |
| 7 | label | "Источники:" | `chat.sources` | heading of chip row | sources non-empty |
| 8 | chip origin badge | "Каталог GovBot" / "База знаний" | `trust.originCatalog` / `trust.originKb` | A2 origin label | `type` scenario (or missing) / `kb`; **web chips show no origin badge** |
| 9 | chip link (internal) | scenario title | — | → `/scenarios/{slug}` | type scenario with slug |
| 10 | chip link (external) | "↗" (aria "{title} — официальный источник") | `chat.officialSourceLabel` | opens `source_url` in new tab (`rel=noopener noreferrer`) | scenario chip with `source_url` |
| 11 | chip link | title → `source_url`/`url` new tab; plain span if no href | — | KB / web citation | type kb / web |
| 12 | chip badge | "живой поиск" | `chat.liveBadge` | marks uncurated web result | type web |
| 13 | button | "👍" (aria "Полезно") | `chat.feedbackUp` | `POST /messages/{id}/feedback/ {rating:"up"}`; optimistic | `canRate`: assistant, not pending, not notice, numeric id, auth |
| 14 | button | "👎" (aria "Не помогло") | `chat.feedbackDown` | posts `down` immediately, opens reason field | same |
| 15 | textarea | placeholder "Что было не так? (необязательно)" | `chat.feedbackReasonPlaceholder` | optional reason, max 500 chars | after 👎 (until sent) |
| 16 | button | "Отправить" | `common.send` | re-posts `down` with reason, hides field | after 👎 |
| 17 | block | "Не помогло? Обратитесь на официальную линию:" + 3 tel links (see HelpContacts compact) | `help.notHelpful` | C6 hand-off to official lines | `rated === "down"` (local state only; not restored on reload) |

Notice variants (`kind === "error" | "degraded"`, or `model === "fallback"`): rendered as a `.notice` box
with icon, title ("Не удалось получить ответ" / "Ответ из готового каталога"), markdown body, optional
sources, optional "Повторить" button (`r6.retry`). No author row, no 🔊/share/👍/👎/ungrounded.

User bubble: author "Вы" + plain text only; no controls (no edit, copy, resend).

---

## Component: `components/RelatedQuestions.jsx`

| # | Element | Text (RU) | i18n key | Why | Condition |
|---|---|---|---|---|---|
| 1 | label | "Похожие вопросы" | `chat.relatedTitle` | — | items > 0 |
| 2 | chips (≤3) | catalog scenario titles from `GET /chat/related/?message&lang` | — | clicking sends that title as a new user message | after a successful non-degraded reply, when not streaming; cleared on send / conversation switch. Guests only while `guest_chat` on |

---

## Component: `components/AiNotice.jsx`
`AiDisclaimer` (under composer, also in Embed fallback) and `AiOnboarding` (modal) — see Chat Regions 0 and 5.

## Component: `components/HelpContacts.jsx`

| # | Element | Text (RU) | i18n key | Where used |
|---|---|---|---|---|
| 1 | tel: link | "112 — Экстренная помощь (SOS)" | `help.emergency` | Footer (compact), after 👎 (compact), Privacy page (full) |
| 2 | tel: link | "1173 — Линия для туристов" | `help.tourist` | same |
| 3 | tel: link | "1242 — Поддержка my.gov.uz" | `help.portal` | same (+ header shows 1242 separately via HeaderTools) |
| 4 | link (full only) | "my.gov.uz — официальный портал госуслуг ↗" | `help.portalLink` | Footer col, Privacy |
| 5 | link (full only) | "my.gov.uz для иностранцев ↗" | `help.foreignersLink` | Footer col, Privacy |

Numbers are hardcoded in `OFFICIAL_LINES` (verified against my.gov.uz/ru/for-foreigners per comment).

## Component: `components/ConfirmDialog.jsx` (`useConfirm`)

| # | Element | Text (RU) | i18n key | Notes |
|---|---|---|---|---|
| 1 | modal title | "Подтвердите действие" (default) | `admin.confirmTitle` | **admin.* key reused for user-facing chat delete** |
| 2 | message | caller-supplied, e.g. "Удалить этот диалог?" | `chat.deleteConfirm` | — |
| 3 | button | "Отмена" | `common.cancel` | initial focus |
| 4 | button | "Удалить" (danger) / "Подтвердить" | `common.delete` / `common.confirm` | — |
| — | fallback | `window.confirm` when provider missing (tests) | — | — |

## Component: `components/Modal.jsx`
Portal dialog: title (`aria-labelledby`), "×" close (`common.close` "Закрыть"), focus trap, Esc,
backdrop click (only if mousedown started on backdrop), body scroll lock, focus return. Used by onboarding, confirm, Profile delete, all admin forms.

## Component: `components/PasswordField.jsx`
Label + password input + toggle button eye/eyeOff ("Показать пароль" / "Скрыть пароль", `r6.showPassword/hidePassword`, `aria-pressed`). Used on Login/Register. **Not used** in Profile delete-account modal (plain `<input type=password>` there).

## Components: `GridSpinner.jsx` / `Spinner.jsx`
3×3 SMIL pulse grid, `aria-hidden`; `Spinner` wraps it in `role=status` with "Загрузка…" (`common.loading`) or custom label. Pauses SMIL on `prefers-reduced-motion`. `full` variant for route fallback.

## Component: `components/ErrorBoundary.jsx`
Trilingual hardcoded fallback (no i18n): "Xatolik / Ошибка / Something went wrong", "Sahifani qayta yuklang · Перезагрузите страницу · Please reload the page.", button "Bosh sahifa · На главную · Home" → `window.location.assign("/")`. Logs via `console.error`.

## Component: `components/OfflineBanner.jsx` — see Global banners.

## Component: `components/ShareButton.jsx` — see MessageBubble #3; also used non-compact on ScenarioDetail (out of scope).

---

## Hooks / utils defining user-visible behaviour

| Module | Behaviour | Browser dependency / gating |
|---|---|---|
| `hooks/useSpeechInput.js` | one-shot dictation (`continuous=false`, `interimResults=false`), lang map uz→`uz-UZ`, ru→`ru-RU`, en→`en-US`; `supported=false` hides mic | `SpeechRecognition`/`webkitSpeechRecognition` — Chromium + Safari; Firefox none. Uzbek recognition quality depends on vendor (Google) |
| `hooks/useSpeechOutput.js` | TTS; `supported` only when a voice with matching language prefix exists; listens `voiceschanged`; cancels on unmount | `speechSynthesis`; **uz voice usually absent** → button hidden for Uzbek answers |
| `utils/exportConversation.js` | Markdown file `<slug(title)>.md`, sections per message, sources list | Blob + `<a download>`; works everywhere; iOS Safari opens preview instead of saving |
| `utils/pwaInstall.js` + `hooks/usePwaInstall.js` | captures `beforeinstallprompt` at boot; `promptInstall()`; `isStandalone()`, `isIos()`; Install card lives on `/guide` (`components/InstallCard.jsx`, out of scope) | Chromium only for prompt; iOS shows manual Share → Add to Home Screen text |
| `main.jsx` Save-Data | `html[data-lite]` strips chat bg + motion | `navigator.connection.saveData` — Chromium only |
| `theme/a11y.js` | low-vision mode (`data-a11y=high`): XL font, high contrast, underlines, 4px focus ring | header eye toggle; persisted |
| `theme/ThemeContext.jsx` | font scale `s/m/l/xl` (XL font), accent, chat background | Profile page; persisted per device |
| `utils/pendingQuestion.js` | keeps an "Ask AI" question across the `/login` detour (`sessionStorage`) and shows "Ваш вопрос сохранён — продолжим после входа" (`r6.carriedQuestion`) on Login/Register | — |

---

## /profile — `pages/Profile.jsx` (ProtectedRoute)

Purpose: account settings, per-device appearance, privacy self-service.

### Section 1 — "Аккаунт" (`profile.account`)

| # | Element | Text (RU) | i18n key | Why | Condition |
|---|---|---|---|---|---|
| 1 | input (disabled) | "Эл. почта" | `profile.email` | read-only identity | auth |
| 2 | input text | "Имя", placeholder "Ваше имя", max 120 | `profile.name`, `profile.namePlaceholder` | edits `full_name` | auth |
| 3 | 3 segmented buttons | "Язык": UZ / RU / EN | `profile.language` | applies `i18n.changeLanguage` immediately, persists only on Save (one PATCH with name) | auth. **Behaviour differs from header switcher**, which PATCHes instantly |
| 4 | button (submit) | "Сохранить" / "Загрузка…" | `profile.save`, `common.loading` | `PATCH /auth/me/` with changed fields only | auth |
| 5 | text | "✓ Сохранено" | `profile.saved` | success | after save |
| 6 | text | "Произошла ошибка" | `errors.generic` | failure | on error |

### Section 2 — "Внешний вид" (`profile.appearance`)

| # | Element | Text (RU) | i18n key | Why | Condition |
|---|---|---|---|---|---|
| 1 | button | "Сбросить" | `profile.reset` | resets accent/font/chatBg to defaults | — |
| 2 | 6 swatch buttons | "Акцент" — aria names "Бирюзовый / Синий / Фиолетовый / Зелёный / Розовый / Янтарный" | `profile.accent` (names hardcoded in `ACCENT_NAMES`) | `data-accent` | — |
| 3 | 4 segmented buttons | "Размер шрифта": "Мелкий / Средний / Крупный / Очень крупный" | `profile.fontSize`, `profile.font_s/m/l/xl` | `data-font` (XL font) | — |
| 4 | 5 segmented buttons | "Фон чата": "Обычный / Узор / Точки / Тёплый / Холодный" | `profile.chatBg`, `profile.bg_*` | `data-chat-bg` | — |
| — | text | "Настройки сохраняются на этом устройстве." | `profile.appearanceHint` | **defined but never rendered** | — |
| — | toggle | "По умолчанию отвечать простым языком" | `profile.plainDefault` | **defined but never rendered** (plain toggle lives only in composer) | — |

### Section 3 — "Конфиденциальность и данные" (`profile.privacy`, danger zone)

| # | Element | Text (RU) | i18n key | Why | Condition |
|---|---|---|---|---|---|
| 1 | text | "Скачайте всё, что GovBot хранит о вас, или удалите аккаунт вместе со всеми диалогами." | `profile.privacyHint` | — | — |
| 2 | button | "⬇ Скачать мои данные" | `profile.export` | `GET /auth/me/export/` → downloads `govbot-my-data.json`; **no error handling** (unhandled promise if request fails) | — |
| 3 | button (danger-outline) | "Удалить аккаунт" | `profile.deleteAccount` | opens modal | — |
| 4 | modal | title "Удалить аккаунт?", body "Аккаунт и все диалоги будут удалены безвозвратно. Введите пароль для подтверждения.", input "Пароль" | `profile.deleteConfirmTitle/Body`, `auth.password` | — | — |
| 5 | button | "Отмена" | `common.cancel` | close | — |
| 6 | button (danger) | "Удалить аккаунт" | `profile.deleteAccount` | `POST /auth/me/delete/ {password}` → `logout({revoke:false})` | disabled until password typed |
| 7 | text (alert) | "Не удалось удалить аккаунт. Проверьте пароль." | `profile.deleteFailed` | error | on failure |

Logout itself is not on the Profile page — only in the Navbar ("Выйти").

---

## /admin — `pages/Admin.jsx` (AdminRoute: `user.is_staff`; else → `/`)

Purpose: staff console. Left `<nav class="admin-nav">` with 9 buttons (`aria-current=page`), one panel at a time. Tab labels from `admin.*`.

| # | Tab (RU) | i18n key | Main content | Main actions |
|---|---|---|---|---|
| 1 | "Обзор" | `admin.overview` | 4 KPI tiles (Сообщений / Диалогов / Активные пользователи / Нужна перепроверка), health status pill, stale list (≤8), catalog gaps (≤5) | click stale title → jump to Сценарии tab; click gap question → opens Сценарии tab with "new scenario" form prefilled (title seeded in all 3 languages) |
| 2 | "Пользователи" | `admin.users` | table: user, email, role pill (Админ/Участник), status pill (Активен/Заблокирован), language, chat count | per row: "Сделать админом"/"Снять админа" (`PATCH is_staff`), "Заблокировать"/"Разблокировать" (`PATCH is_active`), "Удалить" (confirm "Удалить {{email}}?"); all disabled for self |
| 3 | "Чаты" | `admin.conversations` | paginated table (user email, title, language, messages, updated); row click opens modal | pager "Назад"/"Далее"; modal shows thread via `MessageBubble` (read-only, with 👍/👎 badge + reason) and "Удалить диалог" (confirm) |
| 4 | "Категории" | `admin.categories` | card grid (icon, name, slug · N сценариев) | "+ Новая категория"; per card "Изменить" / "Удалить" (confirm "Удалить эту категорию и все её сценарии?"); form modal: slug, icon, order (edit only), name + description via `MultiLangField` (UZ/RU/EN tabs with filled-dot) |
| 5 | "Сценарии" | `admin.scenarios` | card grid (title, category · slug, "Нужна перепроверка" pill) | "+ Новый сценарий" (disabled until a category exists); per card: status `<select>` Черновик/На проверке/Опубликовано (instant PATCH), "Изменить", "История (n)" → revisions modal with "Восстановить" per revision (confirm), "Удалить" (confirm). Wide form modal: category, slug, order, tags, status, official source URL, "Дата проверки", audience checkboxes (Гражданин Узбекистана / Иностранный резидент / Турист), title / body (markdown) / "Список документов (по одному в строке)" multi-language |
| 6 | "База знаний" | `admin.knowledge` | table of KB sources (title/url, type, status pill, chunk count); hint "Новые источники ставятся в очередь и индексируются фоновой задачей." | "+ Добавить источник" modal: type radio Ссылка/Текст/Файл (PDF, DOCX, TXT, MD), name, URL / textarea / file input, language select auto/UZ/RU/EN; per row "Переиндексировать", "Удалить" (confirm) |
| 7 | "Аналитика" | `admin.analytics` | period select 7/30/90 дней; tiles Сообщений / Диалогов; "Частые термины вопросов"; "По языкам" bars; "Пробелы каталога" (with "Варианты: …" paraphrases); "Недавние 👎 ответы" (≤8, with reason) | click gap question → prefilled new scenario (same as Overview) |
| 8 | "Статистика" | `admin.usage` | period select 7/30/90 (bare numbers, no label); KPI tiles; "Сообщений в день" bar chart (`role=img`); "По языкам" list | none (read-only) |
| 9 | "Система" | `admin.system` | status cards: База данных OK/DOWN, OpenAI mode, Эмбеддинги present/expected, Лимит (burst throttle); totals list | none (read-only) |

Admin-only component `components/admin/MultiLangField.jsx`: label, 3 tab buttons (UZ/RU/EN, dot when filled), input or textarea; placeholder "{label} (RU) — markdown supported" is **hardcoded English**.

---

## Observations

1. **Per-answer control overload.** A single grounded assistant reply exposes 8 controls (🔊, share, 👍, 👎, 2 links per source chip) plus up to 3 related chips, then 2 more (reason textarea + "Отправить") and 3 tel links after 👎. With header (14) and composer (4) that is ~32 interactive elements on screen for one turn.
2. **Three emoji/glyph-only buttons in the composer and bubble** ("🎤", "↑", "■", "🔊", "👍", "👎") rely on `aria-label`; sighted users get no text, and the emoji render differently per OS. "■" is used for both "stop answer" and "stop reading".
3. **Duplicate "Новый чат"**: sidebar primary button and toolbar button do the same thing; on desktop both are visible when a conversation is open.
4. **Four controls depend on browser APIs that silently vanish**: mic (`SpeechRecognition` — no Firefox), read-aloud (needs a voice for the language — Uzbek almost never available, so the feature effectively does not exist for the default language), share (`navigator.share` — no Firefox desktop), Save-Data lite (`navigator.connection` — Chromium only). The Landing even says "Голосовой вопрос и озвучка работают, если их поддерживает ваш браузер." instead of guaranteeing them.
5. **"Экспорт чата"** sits in the always-visible toolbar for every user (incl. guests and embed) though it is a rare action; it also exports stop/error bubble text verbatim.
6. **Plain-language toggle is per browser, not per account** (`localStorage`), yet `profile.plainDefault` ("По умолчанию отвечать простым языком") exists unused — a planned Profile setting never wired. Likewise `chat.plainLanguageHint` and `profile.appearanceHint` are dead strings.
7. **402 `plan_limit` is not handled**: the client maps only 429 to a specific text; a billing-limit response renders as "Произошла ошибка соединения. Ваш вопрос сохранён." — misleading once billing is enabled (the server sends a localized `detail`, which the frontend ignores because `fetch` streaming errors carry only `status`).
8. **Guest limit messaging mismatch**: marketing says "3 вопроса — без регистрации, бесплатно" (Landing/Guide, flag-gated), but the chat never shows a remaining counter; the actual limit is a 3/min burst + 10/day throttle, surfaced only as the generic 429 text with no sign-in CTA at that moment.
9. **Degraded banner is sticky**: `degradedSeen` never resets until reload, so after one fallback reply the "ИИ сейчас временно недоступен" banner stays even when later answers are live.
10. **Hotlines 112/1173/1242 are absent from the chat view** (footer hidden on `/chat`); only 1242 is in the header, and 112/1173 appear only after a 👎. The 👎 hand-off is local state and disappears on reload.
11. **Inconsistent language-change behaviour**: header switcher PATCHes the profile immediately; Profile page segmented control applies locally and persists only on "Сохранить". `common.delete` ("Удалить") vs `admin.delete` vs `chat.deleteConfirm` wording is fine, but the confirm dialog title for chat deletion reuses `admin.confirmTitle` ("Подтвердите действие").
12. **Trust signals compete**: ungrounded note, origin badges (Каталог GovBot / База знаний), "живой поиск" badge, "Ответ на языке: …" note, disclaimer under input and onboarding modal all appear in the same column; web chips lack an origin badge while the others have one.
13. **No copy-to-clipboard** on answers (share only works where Web Share exists; `shareText` has a clipboard fallback but `ShareButton` hides itself when `canShare()` is false, so the fallback is unreachable).
14. **Conversation list has no rename, search or date grouping**; the only item action is delete with a confirm. Sidebar drawer toggle button text "Диалоги" doubles as the heading.
15. **Flag-gated surfaces**: guest chat & related-questions for guests (`guest_chat`), "3 вопроса" copy (`guest_chat` + logged out), degraded banner (`ai_mode === degraded`), "mock"/"catalog" model labels (`ai_mode`), Admin link (`is_staff`), Embed fallback card (`guest_chat` off), hotline/a11y header tools (always). Telegram flag (`telegram_bot`) is fetched but unused in these pages.
