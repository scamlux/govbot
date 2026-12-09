# GovBot frontend — PUBLIC pages & shared chrome inventory

Source: `/Users/muhammadumar/dev/projects/govbot/.claude/worktrees/legal-corpus-kb/frontend/src`
RU strings from `i18n/ru.json`. Read-only audit; nothing edited.

Legend for Condition column: `all` = always; `guest` = signed-out; `auth` = signed-in; `admin` = `isAdmin`;
`flag:guest_chat` = `/api/config/` `guest_chat` true; `device:*` = capability detection; `DECOR` = aria-hidden, no meaning.

Shared helper that governs every "ask the AI" CTA: `utils/pendingQuestion.askAiTarget({canChat, question})` —
`canChat = user || guest_chat` → `/chat` with `state.prefill`; otherwise saves question to sessionStorage and
redirects to `/login` with `state.from=/chat` (login/register then show the "question saved" notice).

---

## Routing — `App.jsx`

| Route | Component | Guard | Notes |
|---|---|---|---|
| `/` | Landing | none | |
| `/login` | Login | redirects to `from`/`/chat` if already auth | |
| `/register` | Register | same | |
| `/chat` | ChatRoute → Chat | `guest_chat` ? `<Chat guest/>` : ProtectedRoute | waits for config before deciding (spinner) |
| `/scenarios` | ScenarioCatalog | none | |
| `/scenarios/:slug` | ScenarioDetail | none | |
| `/about` | About | none | |
| `/guide` | Guide | none | |
| `/privacy` | Privacy | none | also the target of "Terms of use" |
| `/profile` | Profile | ProtectedRoute | out of scope |
| `/admin` | Admin | AdminRoute | out of scope |
| `/embed` | Embed | none; **no chrome** (no Navbar/Footer/Tricolor/palette) | out of scope |
| `*` | NotFound | none | |

Global chrome order: skip link → `Tricolor` → `OfflineBanner` → `Navbar` → `<main>` → `Footer` (hidden on `/chat*`) → `CommandPalette` (portal).
Global shortcut: Ctrl/⌘+K toggles palette; palette closes on route change.
Document titles per route via `hooks/useDocumentTitle` (`r6.doc*`), e.g. `r6.docHome` = «GovBot — помощник по госуслугам».

| # | Element | Text (RU) | i18n key | Action / why | Condition |
|---|---|---|---|---|---|
| 1 | link (skip) | Перейти к основному содержимому | common.skipToContent | focus `#main`; a11y | all (visually hidden until focused) |

---

## Shared chrome — `components/Tricolor.jsx`

Purpose: 1px flag-coloured strip at the very top ("the only national accent").

| # | Element | Text | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 1 | div | — | — | DECOR (aria-hidden) | all |

---

## Shared chrome — `components/OfflineBanner.jsx`

Purpose: tells the user they are offline; catalog still readable from SW cache.

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 1 | text (role=status) | Вы офлайн — показываем сохранённое содержимое. | common.offline | none (informational) | device: `navigator.onLine === false` |

---

## Shared chrome — `components/Navbar.jsx` (+ `HeaderTools.jsx`, `LanguageSwitcher.jsx`)

Purpose: single white header — brand left, primary nav centre, utilities + auth actions right; burger drawer on mobile.

### Brand

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 1 | link + inline SVG mark | GovBot | brand | → `/`; closes drawer | all |

### Primary nav (`<nav aria-label="Основная навигация">`, key `nav.primary`)

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 2 | NavLink | Каталог | nav.scenarios | → `/scenarios` | all |
| 3 | NavLink | ИИ-чат | nav.chat | → `/chat` (guest: chat if `guest_chat`, else `/login`) | all |
| 4 | NavLink | О проекте | nav.about | → `/about` | all |
| 5 | NavLink | Инструкция | nav.guide | → `/guide` | all |
| 6 | NavLink | Админ | nav.admin | → `/admin` | admin |
| 7 | LanguageSwitcher (drawer copy) | UZ / RU / EN | common.language (group label) | changes i18n + PATCH profile if auth | mobile drawer only (CSS) |
| 8 | button | Выйти | nav.logout | `logout()` → navigate `/` | mobile drawer, auth |
| 9 | link (btn-primary block) | Войти | nav.login | → `/login` | mobile drawer, guest |

### Right-hand actions (`.nav-actions`)

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 10 | link `tel:1242` + phone icon | 1242 (aria: Линия поддержки 1242) | gov.hotline | dials 1242 (my.gov.uz support) | all (HeaderTools) |
| 11 | toggle (eye icon) | aria: Режим для слабовидящих | gov.a11yLabel | toggles low-vision mode (`theme/a11y`), persisted | all (HeaderTools) |
| 12 | button (search icon) | aria: Поиск тем (Ctrl+K) | nav.searchHint | opens CommandPalette | all (when `onOpenSearch` passed — always from App) |
| 13 | LanguageSwitcher (desktop) | UZ / RU / EN | common.language | as #7 | desktop (CSS `.nav-lang`) |
| 14 | link avatar / initial | aria: Профиль | nav.profile | → `/profile` | auth |
| 15 | button (ghost sm) | Выйти | nav.logout | logout → `/` | auth |
| 16 | link (btn-primary sm) | Войти | nav.login | → `/login` | guest |
| 17 | button burger | aria: Меню | nav.menu | toggles drawer (`aria-expanded`) | mobile (CSS) |

Distinct texts: ~13. Duplicates: "Войти"/"Выйти" rendered twice (desktop + drawer); LanguageSwitcher rendered twice.
Note: no "Register" entry point in the header — only via Login page footer link.

---

## Shared chrome — `components/CommandPalette.jsx`

Purpose: global Ctrl/⌘+K search of catalog topics, with an "ask the AI" escape hatch. ARIA combobox/listbox; portal.

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 1 | dialog | aria: Поиск | palette.title | modal; backdrop click / Esc closes; focus returns to opener | open |
| 2 | input (combobox) | placeholder: Найдите тему или спросите ИИ… | palette.placeholder | debounced 300ms `GET /scenarios/?search=` → up to 8 results | open |
| 3 | option ×N | `{scenario.title}` + `{excerpt}` hint | (API) | → `/scenarios/{slug}` | query non-empty & results |
| 4 | option (last) | 💬 Спросить ИИ: «{{q}}» | palette.ask | `askAiTarget` → `/chat` prefill or `/login` | query non-empty |
| 5 | text | Подходящих тем нет. | palette.empty | — | query non-empty & 0 results |
| 6 | text (hint) | ↑↓ — выбор · Enter — открыть · Esc — закрыть | palette.hint | keyboard help | open |

Distinct texts: 5. Duplicates: "Спросить ИИ" semantics also on Landing AskBox, Catalog empty state, Detail sticky button.

---

## Shared chrome — `components/Footer.jsx` (+ `HelpContacts.jsx`)

Purpose: compact footer — hotlines row, 3 link columns, legal line. Hidden on `/chat*`. `id="help"`.

### Hotlines (`HelpContacts compact`)

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 1 | link `tel:112` | 112 — Экстренная помощь (SOS) | help.emergency | dials | all |
| 2 | link `tel:1173` | 1173 — Линия для туристов | help.tourist | dials | all |
| 3 | link `tel:1242` | 1242 — Поддержка my.gov.uz | help.portal | dials (same as header hotline) | all |

### Column 1 — nav (`aria-label` Навигация, `footer.navTitle`)

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 4 | heading h2 | Навигация | footer.navTitle | — | all |
| 5 | link | Главная | nav.home | → `/` | all |
| 6 | link | Каталог | footer.catalog | → `/scenarios` (same text as nav.scenarios but different key) | all |
| 7 | link | ИИ-чат | nav.chat | → `/chat` | all |
| 8 | link | О проекте | nav.about | → `/about` | all |
| 9 | link | Инструкция | nav.guide | → `/guide` | all |

### Column 2 — help

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 10 | heading h2 | Помощь | footer.help | — | all |
| 11 | ext link ↗ | my.gov.uz — официальный портал госуслуг | help.portalLink | new tab https://my.gov.uz | all |
| 12 | ext link ↗ | my.gov.uz для иностранцев | help.foreignersLink | new tab https://my.gov.uz/ru/for-foreigners (RU URL regardless of UI lang) | all |

### Column 3 — legal (`aria-label` Правовая информация, `gov.legalNav`)

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 13 | heading h2 | Правовая информация | gov.legalNav | — | all |
| 14 | link | Конфиденциальность | footer.privacy | → `/privacy` | all |
| 15 | link | Условия использования | gov.terms | → `/privacy` (**no terms page; code comment says pending**) | all |

### Legal line

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 16 | text | GovBot простым языком объясняет госуслуги Узбекистана. Это не государственный сервис. | footer.about | disclaimer | all |
| 17 | text | © 2026 GovBot. Информация носит ознакомительный характер; за официальными решениями обращайтесь в уполномоченный орган. | gov.legal | disclaimer | all |

Distinct texts: ~15. Duplicates: nav links repeat the header 1:1 (+Главная); 1242 appears in header and footer; my.gov.uz links repeat in Privacy page (HelpContacts non-compact).

---

## `/` — `pages/Landing.jsx`

Purpose: marketing landing — hero ask box, sample answer, audience cards, accessibility, regions, 3 steps, closing CTA.
Flags: `canChat = user || guest_chat`; `showFree = !user && guest_chat`.

### 0. Frieze

| # | Element | Text | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 1 | SVG girih pattern strip | — | — | DECOR (`Ornaments.GirihFrieze`) | all |

### 1. Hero (`aria-labelledby=hero-title`)

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 2 | SVG gold arch | — | — | DECOR (`HeroArch`) | all |
| 3 | pill eyebrow + dot | Для каждого · 14 регионов · 3 языка | civic.landing.eyebrow | — | all |
| 4 | h1 | На каждый вопрос — / понятный путь. | civic.landing.h1a / h1b | — | all |
| 5 | lead p | GovBot — помощник по госуслугам для каждого жителя… на вашем языке. (≈20 words) | civic.landing.lead | — | all |
| 6 | input (text) | placeholder: Напишите или скажите вопрос; label (hidden): Ваш вопрос | civic.landing.askPlaceholder / askLabel | hero question | all |
| 7 | button (mic) | aria: Голосовой вопрос | civic.landing.mic | toggles Web Speech input → fills input | device: SpeechRecognition supported |
| 7b | link (mic icon) | aria: Голосовой вопрос | civic.landing.mic | → `/chat` (**misleading: mic icon that just opens chat**) | device: speech unsupported |
| 8 | button submit | Спросить → | civic.landing.ask | `askAiTarget` → `/chat` (prefill) or `/login`; **submits even with empty question** | all |
| 9 | note | 3 вопроса — без регистрации, бесплатно | civic.landing.free | marketing | guest + flag:guest_chat |

### 2. Sample answer (`aria-label` Пример ответа, `civic.landing.sampleLabel`)

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 10 | badge | Пример | civic.landing.sampleTag | static mock | all |
| 11 | user bubble | Куда обращаться за пенсией? | civic.landing.sampleQ | static | all |
| 12 | bot bubble | Заявление подаётся через my.gov.uz или в ближайшем центре услуг. Я подготовил список нужных документов. | civic.landing.sampleA | static | all |
| 13 | chip (non-interactive) | my.gov.uz | literal | DECOR-ish (looks clickable, isn't) | all |
| 14 | chip | Список документов | civic.landing.sampleChipDocs | non-interactive | all |
| 15 | chip | Озвучить | civic.landing.sampleChipVoice | non-interactive | all |

### 3. "For everyone" (`Section id=everyone`)

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 16 | h2 | Для всех. Никто не остаётся в стороне. | civic.landing.everyoneTitle | — | all |
| 17 | lead | От студента до пенсионера… каждый найдёт ответ (≈15 words) | civic.landing.everyoneLead | — | all |
| 18 | card link | Граждане — Паспорт, ID-карта, прописка, брак, рождение ребёнка. | civic.landing.citizenTitle/Text | → `/scenarios?audience=citizen` | all |
| 19 | card link | Молодёжь и студенты — Первый паспорт, свидетельства, воинский учёт, учёба. | youthTitle/Text | → `/scenarios?category=identity-documents` (category proxy; no audience) | all |
| 20 | card link | Старшее поколение — Пенсия, льготы, медицина. Крупный шрифт и голосовой ответ. | elderTitle/Text | → `/scenarios?category=healthcare` | all |
| 21 | card link | Предприниматели — Открытие ИП и ООО, налоги, лицензии. | businessTitle/Text | → `/scenarios?category=business` | all |
| 22 | card link | Иностранные резиденты — Вид на жительство, разрешение на работу, регистрация. | residentTitle/Text | → `/scenarios?audience=resident` | all |
| 23 | card link | Туристы — Виза, временная регистрация, экстренная помощь 112. | touristTitle/Text | → `/scenarios?audience=tourist` | all |

### 4. Accessibility (`Section id=access`)

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 24 | h2 | Трудно читать? Скажите вслух. | civic.landing.accessTitle | — | all |
| 25 | card (static) + mic icon | Спрашивайте голосом и слушайте ответ | accessVoice | none (not a link) | all |
| 26 | card + glyph "Aa" | Крупный шрифт и высокий контраст | accessFont | none — **does not toggle the a11y mode that exists in header** | all |
| 27 | card + lines icon | Простой язык — без сложных терминов | accessPlain | none | all |
| 28 | card + glyph "UZ · RU · EN" | Узбекский язык — на первом месте | accessLang | none | all |
| 29 | foot note | Голосовой вопрос и озвучка работают, если их поддерживает ваш браузер. | accessNote | caveat | all |

### 5. Regions band (`Section id=regions band`)

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 30 | h2 | От Каракалпакстана до Ферганы. | civic.landing.regionsTitle | — | all |
| 31 | lead | Один помощник — для всей страны… ответ в одном вопросе от вас. (≈17 words) | regionsLead | — | all |
| 32 | 14 pills (static `li`) | Каракалпакстан, Хорезм, Навои, Бухара, Самарканд, Кашкадарья, Сурхандарья, Джизак, Сырдарья, Ташкентская область, **Ташкент (город)** (highlighted), Наманган, Андижан, Фергана | civic.regions.* | none — DECOR (look like filter chips, not clickable) | all |

### 6. Three steps (`Section id=how`)

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 33 | h2 | Ответ за три шага | civic.landing.stepsTitle | — | all |
| 34 | card 1 | Спросите — Напишите или скажите — на узбекском, русском или английском. | step1Title/Text | none | all |
| 35 | card 2 | Получите путь — Шаги, список документов и ссылка на официальный источник. | step2Title/Text | none | all |
| 36 | card 3 | Сохраните и выполните — Отмечайте документы и добавляйте срок в календарь как напоминание. | step3Title/Text | none | all |

### 7. Closing CTA

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 37 | SVG arch+star | — | — | DECOR (`ClosingArch`) | all |
| 38 | h2 | Услуги страны — / в одном вопросе от вас. | civic.landing.closing1/2 | — | all |
| 39 | lead | Ответы на основе официальных источников — на вашем языке. | closingLead | — | !showFree |
| 39b | lead | Первые три вопроса — бесплатно и без регистрации. | closingLeadFree | — | showFree |
| 40 | link btn primary | Задать вопрос | civic.landing.closingCta | → `/chat` (**bypasses askAiTarget; guest w/o flag hits ProtectedRoute → /login without notice**) | all |
| 41 | link btn ghost | Темы | civic.landing.closingTopics | → `/scenarios` | all |

Landing distinct texts: ~55 (+14 region names). Hero ask box & closing CTA both lead to chat (2 ask entry points + nav + palette = 4 on one page).
Duplicated across pages: "Задать вопрос" (Landing closing, About ctaAsk, Guide ask — 3 different keys, same text); "3 questions free" note (Landing free/closingLeadFree, Guide leadFree).

---

## `/about` — `pages/About.jsx`

Purpose: project explainer — problem, solution bento, 5-step pipeline, 4 principles, roadmap, CTA to guide/chat.
Data: `GET /scenarios/categories/` to sum `scenario_count` for the bento tile; falls back to "UZ · RU · EN" glyph.

### 1. Page hero

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 1 | pill eyebrow | О проекте | civic.about.eyebrow | — (same text as nav item) | all |
| 2 | h1 | Разговор с государством — простой, понятный, для всех. | civic.about.h1 | — | all |
| 3 | lead | GovBot — ИИ-помощник, который показывает… чёткий путь по госуслугам. (≈15 words) | civic.about.lead | — | all |

### 2. Problem

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 4 | h2 + lead | Проблема — Нужная информация есть. Но найти её трудно. | problemTitle / problemHead | — | all |
| 5 | card 01 | Информация разбросана — Правила размещены на десятках сайтов… | p1Title/Text | none | all |
| 6 | card 02 | Сложный язык — Официальные тексты полны юридических терминов… | p2Title/Text | none | all |
| 7 | card 03 | Не для всех — Пожилые, иностранцы и те, кто мало пользуется интернетом… | p3Title/Text | none | all |

### 3. Solution bento

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 8 | h2 + lead | Решение — Одно место. Один вопрос. Понятный путь. | solutionTitle / solutionHead | — | all |
| 9 | wide card | ИИ-чат — Задайте вопрос своими словами — ответ опирается на официальный источник. | chatTitle/Text | none (not a link to /chat) | all |
| 10 | mini chat (role=img) | Q: Что нужно, чтобы открыть ИП? / A: Регистрация онлайн по паспорту и ID. Шаги и источник — ниже. | sampleQ / sampleA | static (2nd sample dialog on site; Landing has pension one) | all |
| 11 | cell + count glyph | `{total}` or "UZ · RU · EN" — Каталог готовых инструкций — Самые частые темы — шаг за шагом, на трёх языках. | catalogTitle/Text | none (not a link to /scenarios) | all |
| 12 | cell + check icon | Список документов и напоминания — Отмечайте, что готово… добавьте срок в календарь. | checklistTitle/Text | none | all |

### 4. Pipeline band

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 13 | h2 + lead | Как рождается ответ — Каждый ответ проходит пять этапов. Не догадка — источник. | pipelineTitle / pipelineLead | — | all |
| 14 | step 1 | Вопрос — Текстом или голосом, на любом языке | s1/s1Text | none | all |
| 15 | step 2 | Защита — Паспорт, ПИНФЛ, телефон скрываются | s2/s2Text | none | all |
| 16 | step 3 | Поиск — По официальному каталогу и источникам | s3/s3Text | none | all |
| 17 | step 4 | Объяснение — ИИ складывает шаги простым языком | s4/s4Text | none | all |
| 18 | step 5 | Ответ + источник — Ссылка, список документов, напоминание в календаре | s5/s5Text | none | all |

### 5. Principles

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 19 | h2 | Четыре принципа | principlesTitle | — | all |
| 20 | card | Официальные источники — my.gov.uz, gov.uz, lex.uz — ссылка в каждом ответе. | pr1/pr1Text | none (**overclaims: ungrounded answers exist**) | all |
| 21 | card | Конфиденциальность — Личные номера скрываются. В гостевом режиме ничего не сохраняется. | pr2/pr2Text | none (mentions guest mode even when flag off) | all |
| 22 | card | Честность — Если не уверен — не гадает, а направляет в компетентный орган. | pr3/pr3Text | none | all |
| 23 | card | Открытость — Основные возможности бесплатны для всех. | pr4/pr4Text | none (billing groundwork exists; copy may age) | all |

### 6. Roadmap

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 24 | h2 | Дорожная карта | roadmapTitle | — | all |
| 25 | card + badge "Сейчас" (is-live) | 1 · Веб — ИИ-чат, каталог, 3 языка, списки документов. | now / r1/r1Text | none | all |
| 26 | card + badge "Дальше" | 2 · Мобильное приложение — iOS и Android, push-напоминания, голос, офлайн-каталог. | next / r2 | none (**Android Capacitor app already exists per CLAUDE.md**) | all |
| 27 | card + badge "В планах" | 3 · Интеграции — Вход через OneID, Telegram-бот, связь с госпорталами. | plan / r3 | none (**Telegram bot already implemented, flag-gated**) | all |
| 28 | card + badge "Будущее" | 4 · Регионы — Ближайший центр услуг, очередь и местные правила. | future / r4 | none | all |

### 7. Closing CTA

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 29 | h2 | Посмотрите, как это работает. | ctaTitle | — | all |
| 30 | lead | Визуальная инструкция из шести шагов — за минуту. | ctaLead | — | all |
| 31 | link btn primary | Открыть инструкцию | ctaGuide | → `/guide` | all |
| 32 | link btn ghost | Задать вопрос | ctaAsk | → `/chat` (raw link, no askAiTarget) | all |

About distinct texts: ~60. Duplicates: solution bento repeats Landing's 3-steps and Guide's steps in different wording; second sample dialog; "Задать вопрос" CTA.

---

## `/guide` — `pages/Guide.jsx` (+ `InstallCard.jsx`)

Purpose: 6-step how-to with CSS phone mock-ups, PWA install card, CTA to chat.

### 1. Page hero

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 1 | h1 | Как пользоваться GovBot — за шесть шагов. | civic.guide.h1 | — | all |
| 2 | lead | С телефона или компьютера, на любом языке. | civic.guide.lead | — | all |
| 2b | lead suffix | Первые три вопроса — без регистрации. | civic.guide.leadFree | — | guest + flag:guest_chat |

### 2. Six steps (`aria-label` = h1 text). Each card: phone mock (DECOR), label «Шаг N» (`civic.guide.stepN`), h2, p.

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 3 | step 1 | Напишите или скажите вопрос — Простыми словами. Кнопка микрофона — для голосового вопроса. | g1/g1Text | none | all |
| 3d | phone DECOR | Здравствуйте! / Как поменять паспорт... | phHello / phInput | DECOR | all |
| 4 | step 2 | Получите шаги и источник — Метки под ответом — ссылки на официальный сайт или каталог. | g2/g2Text | none | all |
| 4d | phone DECOR | 1. Подайте заявку / 2. Оплатите пошлину / 3. Биометрия / chips: my.gov.uz, Каталог | phStep1-3 / phCatalog | DECOR | all |
| 5 | step 3 | Отмечайте документы — Отмечайте готовые — полоса покажет, сколько осталось. | g3/g3Text | none | all |
| 5d | phone DECOR | Документы / Паспорт ✓ / ID-карта ✓ / Оплата пошлины | phDocs / phDoc1-3 | DECOR | all |
| 6 | step 4 | Поставьте напоминание — Не пропустите срок — выберите дату, и напоминание добавится в ваш календарь. | g4/g4Text | none | all |
| 6d | phone DECOR | GovBot · напоминание / Срок паспорта истекает через 30 дней / Добавить в календарь | phRemind / phRemindText / phCalendar | DECOR (**the real feature downloads .ics; no "срок истекает" logic exists**) | all |
| 7 | step 5 | Настройте под себя — Язык, крупный шрифт, простой язык и озвучка — в одном месте. | g5/g5Text | none (**"in one place" is not true: lang in header, font in profile/a11y toggle, plain in chat**) | all |
| 7d | phone DECOR | UZ RU EN / Aa Крупный шрифт / Простой язык | phBigFont / phPlain | DECOR | all |
| 8 | step 6 | Войдите, чтобы сохранять — Почта и пароль — полминуты. Ваши чаты сохраняются в аккаунте. | g6/g6Text | none (no link to /register) | all |
| 8d | phone DECOR | Сохраните чат / Войти по почте | phSave / phEmail | DECOR | all |

### 3. Install card (`InstallCard`)

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 9 | h2 + download icon | Установить приложение | installTitle | — | not standalone |
| 10 | p | GovBot откроется с главного экрана как отдельное приложение, а каталог читается и без интернета. | installText | — | not standalone |
| 11 | button | Установить | installButton | `beforeinstallprompt.prompt()` | device: prompt captured |
| 11b | hint | В Safari нажмите «Поделиться» внизу экрана, затем выберите «На экран “Домой”». | installIos | — | device: iOS |
| 11c | hint | В меню браузера выберите «Установить приложение» или «Добавить на главный экран». | installOther | — | other (no prompt) |

### 4. Closing CTA

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 12 | h2 | Готовы? Задайте первый вопрос. | civic.guide.ready | — | all |
| 13 | link btn primary | Задать вопрос | civic.guide.ask | → `/chat` (raw link) | all |

Guide distinct texts: ~40 (incl. ~17 DECOR phone strings). Duplicates: steps 1–4 restate Landing 3-steps + About pipeline; "Задать вопрос".

---

## `/login` — `pages/Login.jsx` (+ `PasswordField.jsx`)

Purpose: email+password sign-in; preserves carried question and `from` route.

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 1 | div `.login-mark` | — | — | DECOR | all |
| 2 | h1 | Вход в GovBot | auth.loginTitle | — | all |
| 3 | notice (role=status, info icon) | Ваш вопрос сохранён — продолжим после входа | r6.carriedQuestion | explains redirect | `state.prefill` or sessionStorage pending question |
| 4 | sub | Войдите по электронной почте, чтобы общаться с ассистентом. | auth.loginSubtitle | — | all |
| 5 | input email (required) | Электронная почта; placeholder `you@example.com` (literal, untranslated) | auth.email | — | all |
| 6 | input password (required) | Пароль; placeholder `••••••••` | auth.password | — | all |
| 7 | toggle (eye) | aria: Показать пароль / Скрыть пароль | r6.showPassword / hidePassword | show/hide | all |
| 8 | error (role=alert) | Неверный email или пароль. | auth.invalidCredentials | on 401 | error |
| 8b | error | Не удалось войти. Попробуйте ещё раз. | auth.loginFailed | other errors | error |
| 9 | button submit | Войти / Выполняется вход… | auth.loginButton / signingIn | `login()` → navigate `from` (default `/chat`) with prefill | all / busy |
| 10 | text + link | Нет аккаунта? Зарегистрироваться | auth.noAccount / registerLink | → `/register` (carries state) | all |

Distinct texts: ~11. Already-authenticated users are redirected to `from`. No "forgot password" flow exists. No social/OneID login.

---

## `/register` — `pages/Register.jsx`

Purpose: create account (name optional, email, password ≥8) → auto sign-in.

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 1 | div `.login-mark` | — | — | DECOR | all |
| 2 | h1 | Создать аккаунт | auth.registerTitle | — | all |
| 3 | notice | Ваш вопрос сохранён — продолжим после входа | r6.carriedQuestion | — | pending question |
| 4 | sub | Зарегистрируйтесь с email и паролем, чтобы начать. | auth.registerSubtitle | — | all |
| 5 | input text | Имя; placeholder Ваше имя (необязательно) | auth.fullName / fullNamePlaceholder | optional | all |
| 6 | input email (required) | Электронная почта; `you@example.com` | auth.email | — | all |
| 7 | password (required, minLength 8) + hint | Пароль — Не менее 8 символов. | auth.password / passwordHint | — | all |
| 8 | toggle eye | Показать/Скрыть пароль | r6.* | — | all |
| 9 | error (role=alert) | DRF field error (email[0] / password[0] / detail — **server language, may be English**) or Не удалось зарегистрироваться. Попробуйте ещё раз. | auth.registerFailed | — | error |
| 10 | button submit | Создать аккаунт / Создание аккаунта… | auth.registerButton / signingUp | `register({... language: i18n.language})` → `from` | all / busy |
| 11 | text + link | Уже есть аккаунт? Войти | auth.haveAccount / loginLink | → `/login` | all |

Distinct texts: ~12. No consent checkbox / link to `/privacy` on the form.

---

## `/scenarios` — `pages/ScenarioCatalog.jsx`

Purpose: browse/search curated scenarios; filter by category pill and (via URL only) audience.
URL params: `category`, `audience` (citizen|resident|tourist), `search` (read once at mount, **not written back**).

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 1 | h1 | Каталог сценариев | scenarios.title | — (nav says just «Каталог») | all |
| 2 | input search | placeholder Поиск тем…; aria Поиск | scenarios.searchPlaceholder / common.search | debounced 300ms reload; not synced to URL | all |
| 3 | filter group | aria Поиск (same label as input) | common.search | — | all |
| 4 | pill (active) | `{roles.X}` × (+hidden «— Все») e.g. Гражданин Узбекистана / Иностранный резидент / Турист | roles.citizen/resident/tourist, roles.all | clears `audience` param | `?audience=` valid |
| 5 | pill | Все | scenarios.allCategories | clear category | all |
| 6 | pill ×N | `{icon} {category.name}` | (API) | set `?category=` | categories loaded |
| 7 | skeleton grid ×6 | — | — | loading placeholder (aria-hidden) | loading |
| 8 | error + button | Не удалось загрузить каталог. / Повторить | errors.loadScenarios / common.retry | reload | error |
| 9 | empty text | Сценарии не найдены. | scenarios.noResults | — | 0 results |
| 10 | button | 💬 Спросить об этом у ИИ | scenarios.askAI | `askAiTarget(question=search)` | 0 results **and** search non-empty (empty category → dead end) |
| 11 | card link ×N | `{title}` + `{excerpt}` (markdown stripped) | (API) | → `/scenarios/{slug}` | results |
| 12 | badge | ✓ Проверено {{date}} | trust.verified | trust signal | `verified_at` set |

Distinct texts: ~10. Note: there is **no UI to set audience** — the only entry is Landing audience cards or hand-typed URL; `scenarios.audience` («Для кого») key is used elsewhere (3 uses, likely Admin). `scenarios.subtitle` («Подобранные ответы…») is defined but unused.

---

## `/scenarios/:slug` — `pages/ScenarioDetail.jsx` (+ `ShareButton.jsx`)

Purpose: full scenario — breadcrumbs, meta strip (source/updated/status), documents checklist with local progress, markdown body, official link, share, reminder, sticky "Ask AI".
Document title overridden to `{title} — GovBot`.

### Loading / error

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 1 | Spinner | — | — | — | loading |
| 2 | text + link | Сценарии не найдены. / Назад к каталогу | scenarios.noResults / backToCatalog | → `/scenarios` (**reuses list-empty copy for a 404 detail**) | error/404 |

### Breadcrumbs (`aria-label="breadcrumb"` literal, untranslated)

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 3 | link | Главная | scenarios.breadcrumbHome (dup of nav.home) | → `/` | all |
| 4 | link | Каталог сценариев | scenarios.title | → `/scenarios` | all |
| 5 | link | `{category.name}` | API | → `/scenarios?category=` | category present |
| 6 | current | `{title}` | API | — | all |

### Header

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 7 | category chip + icon | `{category.name}` (repeats breadcrumb) | API | none (not a link here) | category |
| 8 | h1 | `{title}` | API | — | all |
| 9 | meta strip (info icon) | Источник: `{hostname}` (ext link) · Обновлено: {date} · Статус: проверено {{date}} / на проверке | r6.metaSource / metaUpdated / metaStatus / metaStatusVerified / metaStatusReview | hostname → source_url new tab | source part only if `source_url` |

### Checklist (`aria-labelledby`)

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 10 | h2 | Какие документы подготовить | scenarios.documents | — | all (section always rendered) |
| 11 | text | Список документов по этой теме ещё не структурирован — смотрите инструкцию ниже и официальный источник. | scenarios.documentsEmpty | — | checklist empty |
| 12 | checkbox ×N | `{item}` | API | toggle; persisted localStorage `govbot.checklist.{slug}` | items |
| 13 | text (aria-live) | Готово {{done}} из {{total}} | scenarios.progress | — | items |

### Body & actions

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 14 | markdown body | `{body}` | API | — | all |
| 15 | link btn outline | Проверить в официальном источнике ↗ | trust.checkOfficial | source_url new tab (**2nd link to same URL as meta strip**) | `source_url` |
| 16 | button + icon | Поделиться | native.share | `navigator.share` / Capacitor share; error «Не удалось поделиться» (native.shareFailed) | device: `canShare()` (native or Web Share API) |
| 17 | h2 (visually hidden) | Добавить напоминание в календарь | scenarios.remind | a11y heading | all |
| 18 | input date + label | Дата напоминания | scenarios.remindDate | — | all |
| 19 | button outline + calendar icon | Скачать .ics (web) / Напомнить (native) | scenarios.remindSave / native.remindSave | download `.ics` or schedule local notification; `aria-disabled` w/o date (still clickable, no-op) | all |
| 20 | helper | Выберите дату | r6.remindHelper | — | no date |
| 21 | status (native) | Напоминание установлено на {{date}} в 09:00 / Уведомления отключены… / Выберите дату в будущем / Не удалось установить напоминание | native.remindSet / remindDenied / remindPast / remindFailed | — | native, after save |
| 22 | sticky button primary | 💬 Спросить об этом у ИИ | scenarios.askAI | `askAiTarget(question = «Расскажи подробнее про: {{title}}»)` (scenarios.askPrefill) | all |

Distinct texts: ~20 (+API). Note `scenarios.source` («Официальный источник») and `scenarios.updated` keys exist; detail uses `r6.meta*` instead (near-duplicate keys).

---

## `/privacy` — `pages/Privacy.jsx`

Purpose: draft privacy summary; **English hard-coded for all 3 languages** (only h1, 2 sentences and help block are translated). Also serves as "Terms of use" target.

| # | Element | Text | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 1 | h1 | Конфиденциальность | footer.privacy | — | all |
| 2 | em | *Draft — pending legal review.* | literal EN | — | all |
| 3 | h2 + p | What GovBot is — «GovBot простым языком объясняет госуслуги Узбекистана. Это не государственный сервис.» + trust.disclaimer («GovBot — ИИ-помощник, а не государственный орган…») | footer.about + trust.disclaimer | — | all |
| 4 | h2 + 4 li | What we store — account; conversations; 👍/👎 ratings; guest chat not stored | literal EN | — | all |
| 5 | h2 + p | What leaves the server — sent to OpenAI; masks passport/PINFL/card/phone/email | literal EN | — | all |
| 6 | h2 + 3 li | Your choices — download/delete from **profile** (link `/profile` → ProtectedRoute → login for guests); sign-out revokes; operators may auto-delete | literal EN | → `/profile` | all |
| 7 | h2 | Помощь и официальные контакты | help.title | — | all |
| 8 | HelpContacts (full) | 112 Экстренная помощь (SOS) · 1173 Линия для туристов · 1242 Поддержка my.gov.uz · links my.gov.uz ↗ / для иностранцев ↗ | help.* | tel: / ext links (repeats footer immediately below) | all |

Distinct texts: ~14 (9 EN literals). No "terms of use" content despite being linked as such.

---

## `*` — `pages/NotFound.jsx`

| # | Element | Text (RU) | i18n key | Action | Condition |
|---|---|---|---|---|---|
| 1 | big text | 404 | literal | DECOR (aria-hidden) | all |
| 2 | h1 | Страница не найдена | r6.notFoundTitle | — | all |
| 3 | p | Адрес указан неверно или страница была перемещена. | r6.notFoundBody | — | all |
| 4 | link btn primary | Главная | nav.home | → `/` | all |
| 5 | link btn outline | Открыть каталог | r6.notFoundCatalog | → `/scenarios` (3rd wording for catalog: Каталог / Каталог сценариев / Открыть каталог / Темы) | all |

Distinct texts: 4.

---

## Minor shared components

- **`Section.jsx`** — layout only: `<section aria-labelledby>` + h2 (`.lp-h2`) + optional lead; `band` = full-width white strip. No own text.
- **`Ornaments.jsx`** — `GirihFrieze` (header strip), `HeroArch` (gold iwan behind hero), `ClosingArch` (arch + star). All DECOR, hidden in low-vision mode.
- **`LanguageSwitcher.jsx`** — 3 toggle buttons UZ/RU/EN (`aria-pressed`, `lang` attr), group label «Язык» (`common.language`). Persists to localStorage `govbot.lang` and to profile if auth. Rendered twice in Navbar (desktop + drawer).
- **`HeaderTools.jsx`** — hotline 1242 + low-vision toggle (see Navbar #10–11). `gov.a11y` («Для слабовидящих») and `r6.a11yShort` («Зрение») are defined but unused (icon-only button).
- **`HelpContacts.jsx`** — `OFFICIAL_LINES` 112/1173/1242, optional `intro`, non-compact adds the 2 my.gov.uz links. `help.notHelpful` / `help.source` keys are used by chat (out of scope).
- **`ShareButton.jsx`** — renders only if `canShare()`; else nothing (no copy-link fallback on detail page despite comment "the page already offers copy").
- **`InstallCard.jsx`** — see Guide §3.

Unused i18n keys spotted in scope (0 usages outside i18n/tests): `tagline`, `scenarios.subtitle`, `scenarios.updated`, `gov.a11y`, `gov.brandSub`, `gov.service`, `gov.note`, `gov.trustSources*`, `gov.trustScenarios*`, `gov.trustLangs*`, `gov.sourcesEyebrow`, `gov.sourcesSubtitle`, `gov.source*`, `footer.aboutTitle`, `r6.a11yShort`, `r6.searchShort`, `trust.notVerified` — leftovers from a previous landing design.

---

## Totals (approx. distinct human-visible strings, excluding API content)

| Surface | Distinct texts | Interactive elements |
|---|---|---|
| Navbar (+tools, lang) | 13 | 17 (incl. mobile dupes) |
| CommandPalette | 5 | 2 + N options |
| Footer | 15 | 14 |
| Landing | 55 + 14 regions | 10 (ask input, mic, submit, 6 audience cards, 2 closing CTAs) |
| About | 60 | 2 |
| Guide | 40 (17 DECOR) | 2 (install, ask) |
| Login | 11 | 4 |
| Register | 12 | 5 |
| Catalog | 10 | 3 + N pills + N cards |
| Detail | 20 | 8 + N checkboxes |
| Privacy | 14 (9 EN) | 7 |
| NotFound | 4 | 2 |

Distinct ways to reach chat from a public page: header nav «ИИ-чат», footer «ИИ-чат», palette «Спросить ИИ», Landing ask box, Landing mic fallback link, Landing «Задать вопрос», About «Задать вопрос», Guide «Задать вопрос», Catalog empty-state «Спросить об этом у ИИ», Detail sticky «Спросить об этом у ИИ» — **10 entry points, 3 label variants, 2 behaviours** (`askAiTarget` vs raw `/chat` link).

---

## Observations

1. **Two different "go to chat" behaviours.** Hero ask box, palette, catalog empty state and detail use `askAiTarget` (guest w/o `guest_chat` → `/login` with «Ваш вопрос сохранён» notice). Landing closing, About and Guide CTAs are raw `<Link to="/chat">` → ProtectedRoute → `/login` with **no notice** and nothing saved. Same label «Задать вопрос», different outcomes.
2. **Hero «Спросить» submits an empty question** — navigates to chat (or login) with `prefill: ""`. No validation / disabled state.
3. **Mic icon that is not a mic** — when speech is unsupported the mic button becomes a link to `/chat`; same icon + same aria-label «Голосовой вопрос», but it just opens chat.
4. **Catalog naming inconsistency** — nav «Каталог», page h1 «Каталог сценариев», landing ghost CTA «Темы», 404 «Открыть каталог», footer «Каталог» (separate key `footer.catalog`). Breadcrumb «Главная» uses its own key `scenarios.breadcrumbHome` instead of `nav.home`.
5. **Catalog audience filter has no UI** — only reachable via Landing audience cards or URL; once cleared (×) there is no way to re-apply. Three of six Landing audience cards map to a `category` instead, so «Молодёжь/Старшее поколение/Предприниматели» silently land on a category view with no audience chip.
6. **Catalog `search` param is read on mount but never written back** → refresh/back loses the typed search; palette-driven search is not deep-linkable.
7. **Catalog empty-state dead end** — «Спросить об этом у ИИ» only appears when the search box has text; an empty category (or audience filter with zero results) shows only «Сценарии не найдены.» with no next step.
8. **Detail 404 reuses list copy** «Сценарии не найдены.» (plural, "not found" of a list) for a single missing scenario.
9. **Detail duplicates the official link** — hostname link in the meta strip and a full «Проверить в официальном источнике ↗» button point to the same URL; category appears as breadcrumb *and* as a non-clickable chip directly below.
10. **Privacy page is English-only draft** labelled "Draft — pending legal review", yet is the public target of both «Конфиденциальность» and «Условия использования» (no terms page exists). Its «profile» link sends guests to `/login`. HelpContacts block is rendered twice in a row (page body + footer).
11. **About roadmap contradicts shipped features** — «2 · Мобильное приложение» is "Дальше" (Capacitor Android app exists), «Telegram-бот» is "В планах" (webhook implemented, flag-gated on `TELEGRAM_BOT_TOKEN`). Principle «ссылка в каждом ответе» overclaims (ungrounded replies exist; `trust.ungrounded`). «Основные возможности бесплатны» may age once `billing_enabled` turns on.
12. **Repeated explanatory content across 3 pages** — Landing "3 steps", About "solution bento" + "5-step pipeline", Guide "6 steps" all describe ask → steps/sources → checklist → reminder. Two separate static sample dialogs (pension on Landing, ИП on About). Guide step 5 claims language/font/plain/TTS are "в одном месте" — they are split across header, chat toolbar and profile.
13. **Landing "accessibility" cards are inert** — «Крупный шрифт и высокий контраст» card does nothing although a working low-vision toggle sits in the header; region pills look like filters but are decorative; sample-answer chips (my.gov.uz / Список документов / Озвучить) look clickable but are static.
14. **Flag-gated copy (`guest_chat`)**: Landing «3 вопроса — без регистрации, бесплатно» + «Первые три вопроса — бесплатно…», Guide «Первые три вопроса — без регистрации.» — all hidden when flag is off; "3" is hard-coded in copy while backend limit is `GUEST_THROTTLE_SUSTAINED` (default 10/day) and burst 3/min — numbers don't obviously match. About «В гостевом режиме ничего не сохраняется» shows regardless of flag. No public-page text references Telegram or billing (`telegram_bot`, `billing_enabled` flags unused in scope).
15. **Device-gated items** that silently vanish: ShareButton (needs Web Share/native — no copy fallback), Install card button (needs `beforeinstallprompt`; iOS/other get text hints), hero mic (speech API), native reminder wording «Напомнить» vs web «Скачать .ics». Hard-coded literals bypass i18n: `you@example.com`, `aria-label="breadcrumb"`, `my.gov.uz` chip, "UZ · RU · EN", footer foreigners link is always the `/ru/` URL. Roughly 17 orphaned i18n keys remain from an older landing (`gov.trust*`, `gov.source*`, `tagline`, `scenarios.subtitle`…).
