# Общий код-ревю GovBot — декабрь 2026

Дата: 2026-12-05. База: `main` = `fdbcd47` (PR #21), ветка ревью `legal-corpus-kb`.
Охват: backend (Django/DRF), web (React/Vite), mobile (Expo). Три независимых
статических ревью + прогон тестов; мобильные находки затем проверены на эмуляторе.

Факты о проде на момент ревью: `/api/config/` → `guest_chat: false`;
`/api/health/llm/` → `llm_ok: true, breaker_open: false`; web и backend на `fdbcd47`.

Прогоны: backend `pytest` — 371 passed (21.5 s); web `vitest run` — 27 файлов /
161 тестов passed, `npm run build` — ок, largest chunk 356.67 kB (118 kB gzip);
mobile `tsc --noEmit` — чисто, `jest` — 8 suites / 60 tests passed (после правок 2.0.1).

## Что исправлено в этом цикле (mobile 2.0.1, ветка `fix/mobile-2.0.1`)

| # | Находка | Статус |
|---|---------|--------|
| M0 | **Чат в приложении не работал вовсе**: SSE-эндпоинт отвечал 406 на `Accept: text/event-stream` (DRF согласует renderer до аутентификации, SSE-renderer нет). Найдено при QA 2.0.1 на проде, в 2.0.0 было так же. | Исправлено: `Accept: text/event-stream, */*;q=0.8` + регрессионный тест |
| M1 | Ошибки регистрации/входа схлопывались в одну строку; локализованные per-field сообщения backend выбрасывались | Исправлено: `describeAuthError`, ошибки под полями, 429/5xx/сеть — свои строки |
| M2 | Гостевой чат fail-open: отправка шла в `/chat/guest/stream/` (404) при упавшем/устаревшем `/config/` | Исправлено: отправка только при живом `guest_chat: true`, config не персистится, гость → sign-in с вопросом |
| M3 | Ни одного таймаута у fetch; splash висит, пока Render просыпается | Исправлено: 20 s дедлайн на запрос и на открытие стрима, 60 s idle на стриме, splash ≤ 3 s |
| M4 | Сессия терялась при сетевой ошибке на старте (токены есть, user = null, ретраев нет) | Исправлено: ретраи 5/10/20/30 s + при возврате в foreground, флаг `restoring` |
| M5 | В чат попадал сырой `error.message` («Request failed with status 502», по-английски) | Исправлено: `chatErrorMessage` → ключи i18n; текст backend только для 429 |
| M6 | Тап по напоминанию не открывал сценарий | Исправлено: `onReminderOpened` в root layout (вкл. cold start) |
| M7 | Только `arm64-v8a` — не ставится на 32-битные и x86 | Исправлено: `arm64-v8a` + `armeabi-v7a` (APK 77 MB вместо 50) |
| M8 | `JSON.parse` 2xx-тела без защиты (HTML-заглушка прокси → SyntaxError в UI) | Исправлено: `parseJsonBody` → `ApiError(bad_body)` |
| M9 | `setRefresh` мог бросить после ротации токена на сервере | Исправлено: try/catch, access остаётся в памяти |
| M10 | Язык устройства перезаписывался `preferred_language` при входе | Исправлено: сервер применяется только при регистрации или если язык не выбран |
| M11 | related-GET с текстом вопроса в query string после каждого хода | Не трогали (LOW) |
| M12 | i18n parity uz/ru/en | Без дефекта; локали синхронизированы с web, `guestNote/guestSignIn` → `m.chat.*` |

QA 2.0.1 на эмуляторе (Android 15, x86_64) против прода: установка/запуск ок,
гость → sign-in sheet вместо 404, регистрация с занятым email и цифровым паролем →
два локализованных сообщения под полями, вход сохраняет язык устройства, история
чатов грузится. Стриминг ответа проверен после фикса M0 (см. отчёт в PR).

---

## Backend (Django/DRF) — 14 находок

1. **HIGH** | `backend/config/settings.py:195-197`, `accounts/views.py:38,61` | `NUM_PROXIES` не задан, поэтому DRF `get_ident` берёт всю клиентскую строку `X-Forwarded-For`. Случайный `X-Forwarded-For` на каждом запросе даёт свежий бакет для login/register: лимит 10/мин на брутфорс не работает; гостевые per-IP и webhook-троттлы обходятся так же. → Измерить число хопов за Vercel и Render, выставить `NUM_PROXIES`, добавить троттл по email на login.
2. **HIGH** | `backend/chat/services.py:496-499` (вызовы 536, 592) | `OpenAI(api_key=...)` без `timeout`/`max_retries` (дефолт ≈600 s и 2 ретрая). При зависании OpenAI каждый запрос держит один из 12 слотов gthread (3 воркера × 4), gunicorn timeout 300; breaker открывается только после возврата ошибки — API стоит минутами. → `OpenAI(timeout=20, max_retries=1)` + connect timeout.
3. **HIGH** | `backend/chat/retrieval.py:239-245` (из 313-315) | `_keyword_kb` сканирует все активные чанки (~13.4k юридических) с `select_related("source")` без `.only/.defer`; у юридических источников весь акт лежит в `raw_text`. Фолбэк срабатывает именно на «мимо» вопросах — каждый такой ход тянет многомегабайтный `raw_text` на каждую строку чанка в web-потоке. → `.defer("source__raw_text")` / `.only(...)`, либо pgvector/FTS и кап на скан.
4. **MEDIUM** | `chat/services.py:551-553, 605-608` | Любое исключение (в т.ч. 400 на плохой промпт/контент-фильтр) открывает общий 120-секундный breaker: один странный ввод отправляет всех на catalog fallback на 2 минуты. → Открывать только на connection/timeout/rate-limit/auth/5xx.
5. **MEDIUM** | `chat/telegram.py:110-114, 131-137` | LLM вызывается синхронно внутри webhook; троттл отправляет сообщение и возвращает 429. Telegram ретраит медленные ответы и 429 → дубли ответов и повторные «слишком много запросов». → 200 на троттле, дедуп по `update_id`, ответ в фоне.
6. **MEDIUM** | `knowledge/fetch.py:52-61, 69-71` | Хост резолвится один раз в `_guard`, затем httpx резолвит снова (окно DNS-rebinding); `is_private` не покрывает CGNAT `100.64.0.0/10`. → `not ip.is_global`, коннект к проверенному IP с сохранением `Host`.
7. **MEDIUM** | `chat/views.py:202-225` | Сообщение ассистента создаётся только после завершения генератора. Stop / сон телефона → `GeneratorExit`, сохранение пропускается: сообщение пользователя осиротело, частичный ответ потерян, в истории два user-хода подряд. → Сохранять в `try/finally` (частичный контент с флагом).
8. **MEDIUM** | `chat/views.py:88-92`, `REST_FRAMEWORK` | `_history_payload` грузит всю беседу каждый ход при используемых 10; нет `DEFAULT_PAGINATION_CLASS` — список бесед, `AdminUserListView`, список KB-источников без ограничения. → Срез последних 10 в запросе + пагинация по умолчанию.
9. **MEDIUM** | `billing/click.py:90, 104-123`; `payme.py:138` | Проверка «busy» есть только в Payme `create`; Click `_prepare`/`_complete` не смотрят на открытую/выполненную транзакцию другого провайдера по тому же заказу. Два оплаченных чекаута → `perform_transaction` дважды, два периода. → В Click отклонять при `order.status == PAID` или чужой CREATED/PERFORMED; проверять статус в `_complete`.
10. **LOW** | `accounts/views.py:~207`, `token_blacklist` | Удаление аккаунта делает `get_or_create` на каждый `OutstandingToken`; `flushexpiredtokens` никто не запускает — таблицы растут с каждым логином/ротацией. → Bulk-blacklist + расписание `flushexpiredtokens`.
11. **LOW** | `billing/payme.py:182` | `statement` грузит все транзакции и фильтрует по времени в Python. → Индексированная колонка `time`, фильтр в SQL.
12. **LOW** | `settings.py:262,273` | CORS-regex и `CSRF_TRUSTED_ORIGINS` доверяют всем `*.vercel.app`. → Только точные prod/preview хосты.
13. **LOW** | `chat/views.py:116-190`, `chat/services.py:405-483` | Pre-flight логика скопирована в три view; `catalog_only_reply` и `fallback_reply` почти идентичны. → Общие хелперы.
14. **MEDIUM (maintainability)** | `scenarios/management/commands/seed_scenarios.py` (1918 строк) | Контент зашит в код. → Вынести в JSON/YAML. Остальные файлы < 800 строк (`services.py` 609, `settings.py` 432, `views.py` 417, `retrieval.py` 405).

Дополнение по итогам мобильного QA: **стрим-эндпоинты отвечают 406 на `Accept: text/event-stream`** (см. M0). На backend стоит объявить SSE-renderer или `renderer_classes` на stream-view, чтобы любой клиент с честным Accept не ловил 406.

Что хорошо: SSE-фрейминг, degraded fallback и локализованный 429; Payme/Click на `select_for_update`, constant-time сравнении и идемпотентных стейт-машинах; атрибуты refresh-cookie, staff-only админка, guard `SECRET_KEY`; санитизация `<reference>` и маскирование PII; N+1 закрыты prefetch/annotate.

---

## Web frontend (React/Vite) — 12 находок

Статическое ревью, без браузера; замечания по 390px — из чтения CSS.

1. **HIGH** | `src/pages/Chat.jsx:98-112,186-223` | `streamingText` сбрасывается только внутри guard'а `activeIdRef.current === convId`; `startNewChat`/`openConversation` его не сбрасывают. «Новый чат» или другая беседа посреди стрима → `streamingText` навсегда `""`: висит typing-bubble, пустое состояние не возвращается, related-чипы скрыты. → Сброс `streamingText`/`streamingSources` в `finally` или в обоих методах.
2. **HIGH** | `src/api/endpoints.js:118-160` | `readSseStream` не проверяет, пришёл ли `done`, не делает flush декодера, `JSON.parse` без защиты. Обрыв соединения посреди ответа → частичный текст коммитится как полный ответ с фейковым id, без ошибки и retry. → Бросать «stream interrupted» без `done`, защитить parse.
3. **MEDIUM** | `src/components/MessageBubble.jsx:71,100` (и `ScenarioDetail.jsx:158`) | У `ReactMarkdown` нет `components.a` → ссылки в ответах без `target`/`rel`. Клик по цитате уводит из SPA (в `/embed` — сам iframe). → `<a target="_blank" rel="noopener noreferrer">` для внешних.
4. **MEDIUM** | `src/chat/ConversationList.jsx:13`, `src/styles/r6.css` (≤900px), `src/pages/Chat.jsx:324` | Мобильный drawer скрыт только `translateX(-105%)` — без `inert`/`visibility:hidden`, без Esc, без возврата фокуса; backdrop — кликабельный div; у toggle нет `aria-controls`. → `inert`, Esc-to-close, `aria-controls`.
5. **MEDIUM** | `src/registerSW.js`, `public/sw.js:15-23,86`, `src/App.jsx:21-32` | Нет обработчика `vite:preloadError`; shell `/` кэшируется один раз, `ASSET_CACHE` не чистится внутри версии. После деплоя открытая вкладка ловит 404 на lazy-chunk → ErrorBoundary. → Один reload на `vite:preloadError`, версия кэша по build-hash.
6. **MEDIUM** | `src/chat/Composer.jsx:27-32` | Enter всегда отправляет, нет `isComposing`. На телефоне Enter с soft-keyboard отправляет вместо переноса; подтверждение IME может отправить. → Пропускать при `e.nativeEvent.isComposing`; на touch — newline-on-Enter.
7. **MEDIUM** | `src/components/CommandPalette.jsx:49-64,96-98` | Результаты обновляются после debounce 300 ms, а Enter берёт `options[active]` сразу → открывается верхний хит предыдущего запроса. → Сбрасывать результаты при смене запроса / игнорировать Enter в pending.
8. **MEDIUM** | `src/styles/*.css` (8 файлов) | 37 селекторов определены в 3+ файлах; `.chat-sidebar`/`.chat-input-bar` — в 5; `--bar-h` 39px в `studio.css` и 3px в `clean.css`; брейкпоинт drawer 768px в `global.css` и 900px в `r6.css`. Раскладка чата на 390px зависит от порядка импортов. → Удалить слои studio/clean/civic в пользу `design.css`.
9. **LOW** | `src/utils/pendingQuestion.js:5-12,37`, `Login.jsx:23`, `Chat.jsx:264-275` | Вопрос живёт в sessionStorage до монтирования Chat; `state.prefill` переживает reload. → Чистить при logout/отказе, `replaceState` после потребления.
10. **LOW** | `src/components/SourceChips.jsx:55`, `ScenarioDetail.jsx:87` | `href` из `source_url`/`url` без allowlist схем; web-search источники недоверенные. `javascript:` блокирует только CSP. → Только `http:`/`https:`.
11. **LOW** | `src/pages/Chat.jsx` (`activeId`) | Активная беседа не в URL: reload/back → пустой новый чат. → `/chat/:id`.
12. **LOW** | `src/pages/Admin.jsx` (1406 строк) | Сильно за лимитом; `Chat.jsx` 390 у границы. → Разнести по файлу на таб.

Что хорошо: access-токен только в памяти, refresh в httpOnly-cookie с single-flight и Web Lock, SSE на той же схеме, миграция legacy localStorage; react-markdown v9 без `dangerouslySetInnerHTML`; строгий CSP, SW не кэширует авторизованные API; focus trap в Modal, ARIA combobox в CommandPalette, Stop/abort работает.

---

## Mobile (Expo) — 12 находок

Исходное ревью — статическое (без `node_modules`); после установки зависимостей всё проверено `tsc`/`jest`/эмулятором. Пути/payload в `endpoints.ts` совпадают с `backend/*/urls.py`; имена SSE-фреймов в `sse.ts` совпадают с `chat/views.py` (meta, delta, sources, status, done). Самые большие файлы: i18n json 577-579 строк, `primitives.tsx` 376, `chat/[id].tsx` 270, `voice.tsx` 249.

Находки 1–12 и их статус — в таблице M1–M12 выше. Подробности исходного ревью:

1. **HIGH** | `src/domain/authErrors.ts:6-12`, `app/auth.tsx:65` | Register → всегда «registerFailed»; login любой 400/401 → «неверные данные»; 429 и 5xx не различаются; локализованные per-field сообщения из `fdbcd47` (email занят, пароль только из цифр) выбрасываются.
2. **HIGH** | `app/chat/[id].tsx:58-71`, `src/hooks/useChatSession.ts:28,81` | Guest gating fail-open: redirect только при truthy `config.data`, autoSend — на `config.isFetched` (срабатывает и при упавшем запросе), `send()` не проверяет `guest_chat`; «config» персистился 7 дней.
3. **HIGH** | `src/api/http.ts:46`, `stream.ts:30`, `refresh.ts:14`, `app/_layout.tsx:44-46`, `AuthProvider.tsx:59-72` | Нет таймаутов; splash скрывается только после boot refresh + `/auth/me` (Render cold start 30-60 s).
4. **HIGH** | `src/auth/AuthProvider.tsx:63-68` | Сеть/5xx на boot → токены есть, user null, ретраев нет: Chat/History шлют на `/auth` при валидной сессии.
5. **MEDIUM** | `useChatSession.ts:114` + `errors.ts:9` | Сырой `ApiError.message` в UI («Not found.», «Request failed with status 502» по-английски).
6. **MEDIUM** | `src/native/notifications.ts:11-24`, `_layout.tsx` | Нет response-listener для напоминаний: тап ведёт на Home.
7. **MEDIUM** | `app.json:63` | Только `arm64-v8a`.
8. **MEDIUM** | `src/api/http.ts:71` | `JSON.parse` 2xx-тела без защиты.
9. **MEDIUM** | `src/api/refresh.ts:26` | `setRefresh` может бросить после ротации на сервере — не `ApiError`, не классифицируется.
10. **LOW** | `AuthProvider.tsx:42` | `acceptSession` перезаписывает язык устройства.
11. **LOW** | `useChatSession.ts:96-99` | related-GET с текстом вопроса в query после каждого хода (только для авторизованных).
12. **LOW** | i18n | Parity uz/ru/en в порядке; `m.*` — 223 ключа на язык.

Что хорошо: access в памяти, refresh в SecureStore, токены не логируются, нет `http://`; refresh single-flight для REST и SSE; SSE-парсер терпим к битым фреймам/CRLF; reducer защищает in-flight ход от устаревшей загрузки; 402 plan_limit и offline (NetInfo → react-query, баннер) подключены.

---

## Приоритеты на следующий цикл

1. Backend B1 (`NUM_PROXIES` + троттл по email) — безопасность, 1 час.
2. Backend B2 (`OpenAI(timeout, max_retries)`) + B4 (breaker только на транспортные ошибки) — устойчивость, 1 час.
3. Backend SSE-renderer на stream-view (чтобы 406 не повторился ни для какого клиента) — 30 минут.
4. Backend B3 (`.defer("source__raw_text")`) и B7 (сохранять ответ в `finally`) — 2 часа.
5. Web W1 + W2 (сброс `streamingText`, проверка `done` в `readSseStream`) — 1 час.
6. Billing B9 (cross-provider busy в Click) — до включения оплаты.
