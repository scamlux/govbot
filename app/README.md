# GovBot для Android (Expo, `app/`)

Нативный клиент того же API (`https://govbot-web.vercel.app/api`): React Native + Expo SDK 58,
expo-router, TypeScript. App id `uz.govbot.app` (тот же, что у прежней Capacitor-оболочки 1.x,
поэтому 2.x обновляет её на месте). Установленные приложения не обновляются деплоем сервера —
формат ответов API менять только с путём совместимости (см. `CLAUDE.md` §7a).

```bash
npm install
npm run typecheck   # tsc
npm test            # jest-expo, в т.ч. паритет локалей с frontend/src/i18n
npm run android     # dev-клиент
```

## Сборка APK

Требования: JDK 21, Android SDK (platforms 36, build-tools 36).

```bash
npx expo prebuild --platform android --clean --no-install
cd android && ./gradlew assembleRelease
# → android/app/build/outputs/apk/release/app-release.apk
```

Подпись релиза читает `~/.govbot/keystore.properties` (плагин `plugins/withReleaseSigning.js`):

```properties
storeFile=/absolute/path/govbot-release.jks
storePassword=…
keyAlias=govbot
keyPassword=…
```

Без этого файла APK собирается неподписанным. **Keystore не коммитится и должен быть в бэкапе** —
обновления подписываются тем же ключом.

## Публикация APK

- APK раздаётся через GitHub Releases репозитория `scamlux/govbot`. Текущий релиз — тег
  **`v2.0.2`**, файл `GovBot-2.0.2.apk`
  (`https://github.com/scamlux/govbot/releases/download/v2.0.2/GovBot-2.0.2.apk`).
- Метаданные релиза для сайта лежат в **`frontend/src/config/app.json`** (`version`,
  `versionCode`, `sizeMb`, `minAndroid`, `sha256`, `url`, `releasedAt`). Карточка
  «GovBot для Android» (`frontend/src/components/AppDownloadCard.jsx`) и ссылка в футере
  читают только этот файл.
- Контрольная сумма:

  ```bash
  shasum -a 256 android/app/build/outputs/apk/release/app-release.apk
  ```

- Новый релиз: поднять `version`/`versionCode` в `app.json`, собрать APK, создать релиз
  (`gh release create vX.Y.Z <apk> --title "GovBot X.Y.Z (Android)" --notes-file <notes>`),
  проверить, что download-URL отдаёт файл, затем обновить `frontend/src/config/app.json`
  (версия, размер, SHA-256, URL, дата) одним коммитом.

## iOS

Нужны Xcode и аккаунт Apple Developer (не настроено).
