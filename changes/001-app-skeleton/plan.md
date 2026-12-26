---
status: approved
change: "001"
spec: changes/001-app-skeleton/spec.md
created: 2026-12-23
---

# 001 — План: каркас

## Approach

Аввал асоси умумӣ сохта мешавад: як репозиторий бо ду барнома (`backend`, `frontend`) ва фармонҳои умумӣ дар реша. Баъд сервер: танзим, базаи тестӣ, ҳамаи ҷадвалҳои мавҷи 1 ва ягона суроғаи `/api/health`. Баъд сайт: забон, намуд, ҷойгирӣ ва паёмҳои ҳолати сервер. Дар охир нашр дар Render ва Vercel. Ҳар вазифа аввал тести нокомро менависад, баъд кодро; вазифаҳои T1–T10 дар компютер иҷро мешаванд ва аккаунти нашрро талаб намекунанд.

## Decisions

- D1 — npm workspaces ва версияҳои дақиқ: [ADR-0001](../../docs/adr/0001-workspaces-and-stack.md). Prisma 7.10.1 ва TypeScript 6.0, чунки навтаринҳо ба ҳам мувофиқ нестанд.
- D2 — `/api` тавассути домени сайт: [ADR-0002](../../docs/adr/0002-api-through-vercel.md).
- D3 — Ҳамаи ҷадвалҳо дар як migration, ки пеш аз оғози сервер иҷро мешавад: [ADR-0003](../../docs/adr/0003-one-migration-at-start.md).
- D4 — Схема аз `tz/architecture.md`, қисми 5, гирифта мешавад. Ба он `User.bannedAt` илова шуд, чунки ТЗ дар қисми 4 «манъшуда»-ро барои мавҷи 1 номбар мекунад. Баъди T4 нусхаи схема аз `architecture.md` нест шуда, ба `schema.prisma` ишора мешавад.
- D5 — Базаи тестӣ пеш аз тестҳо пурра тоза мешавад. Барои ҳамин он танҳо вақте қабул мешавад, ки дар `localhost` ё `127.0.0.1` бошад, номаш бо `_test` тамом шавад ва аз `DATABASE_URL` фарқ кунад. Ин аз spec сахттар аст: ҳатто бо хатои танзим базаи Render тоза намешавад.
- D6 — Меню як рӯйхати пурраи 10 банд бо тартиби ниҳоӣ аст, ҳар кадом бо `enabled`. Функсияи нав танҳо `enabled`-и банди худро `true` мекунад. Бо ин се нафар менюро дар як вақт аз нав наменависанд.
- D7 — Рангҳои тайёри Tailwind хомӯш карда мешаванд (`--color-*: initial`), танҳо рангҳои худамон мемонанд. Пас ранги сурх ё сабз дар ягон функсия тасодуфан пайдо намешавад.
- D8 — Матни рост дар компонент хатои ESLint аст. Ҳамаи матнҳо аз `locales/` меоянд, ҳар функсия файли худро дорад.
- D9 — `.env.example` сохта намешавад, чунки `CLAUDE.md` навиштани `.env*`-ро манъ мекунад. Номи танзимҳо дар `README.md` меистад, `backend/.env`-ро ҳар аъзо худаш месозад.
- D10 — Ҷойгирӣ: аз 1280 px се сутун; 768–1279 px сутуни танги меню; то 767 px ном дар боло ва меню дар поён. Дар ҳар се ҳолат номи Lahza намоён аст.

## Contracts

### Фармонҳо дар реша

| Фармон | Кор |
|---|---|
| `npm run dev` | базаро омода мекунад, сервер (3000) ва сайтро (5173) якҷоя сар мекунад |
| `npm run typecheck`, `lint`, `test`, `build` | барои ҳарду барнома; хато дар яке натиҷаро ноком мекунад |

### Танзимҳои сервер (`backend/.env`)

| Ном | Ҳатмӣ | Маъно |
|---|---|---|
| `DATABASE_URL` | ҳа | базаи корӣ |
| `TEST_DATABASE_URL` | барои тест | базаи тестӣ, номаш бо `_test` тамом мешавад |
| `PORT` | не, `3000` | порт |

Хато: `Missing required setting: DATABASE_URL`, бе ягон қимат.

### API

```text
GET /api/health
  200 { "status": "ok", "database": "ok" }
  503 { "error": { "code": "DATABASE_UNAVAILABLE" } }     база дар 3 сония ҷавоб надод
/api/* дигар
  404 { "error": { "code": "NOT_FOUND" } }
Хатои ногаҳонӣ
  500 { "error": { "code": "INTERNAL_ERROR" } }
```

`/api/health` бо `Cache-Control: no-store` меравад.

### Код, ки функсияҳои дигар истифода мебаранд

```ts
// backend/src/core
loadConfig(env): Config                 // config.ts
prisma: PrismaClient                    // prisma.ts
class AppError(status, code, fields?)   // errors.ts, middleware онро ба JSON мегардонад
createApp(): Express                    // app.ts, модулҳои нав дар ҳамин ҷо пайваст мешаванд

// frontend/src
menuItems: { key: MenuKey; to?: string; icon: Icon; enabled: boolean }[]   // app/menu.ts
useServerStatus(): { state: "checking" | "waking" | "ok" | "failed"; retry(): void }
readPreference(key, allowed, fallback), writePreference(key, value)         // shared/lib/preferences.ts
```

- Ҷавоби дурусти сервер танҳо `200` бо JSON-и `status: "ok"` ва `database: "ok"` аст. HTML ё JSON-и дигар хато ҳисоб мешавад.
- Санҷиш: ҳар кӯшиш то 10 сония, байни кӯшишҳо 2 сония. `waking` аз 3 сония, `failed` аз 90 сония. Баъди `ok` ё `failed` санҷиш қатъ мешавад, `retry()` ҳамаро аз сифр сар мекунад.
- Интихоб дар `localStorage`: `lahza.lang` (`tg`, `ru`, `en`) ва `lahza.theme` (`light`, `dark`).
- Матнҳо: `frontend/src/locales/<забон>/<функсия>.json`. Барои 001 файл `shell.json` аст.
- Рангҳо: `--bg`, `--surface`, `--border`, `--text`, `--text-muted`, `--accent`. `--accent` дар ҳарду намуд як кабуд аст.

## Files

- **Нест мешаванд:** `BACKEND/app.js`, `FRONTENT/app.js` (Q-068). Онҳо танҳо як компонентҳои холӣ мебошанд.
- **Реша:** `package.json`, `package-lock.json`, `tsconfig.base.json`, `eslint.config.js`, `.nvmrc`, `.gitignore`, `README.md`, `render.yaml`.
- **Сервер:** `backend/package.json`, `backend/tsconfig.json`, `backend/vitest.config.ts`, `backend/prisma.config.ts`, `backend/prisma/`, `backend/src/`, `backend/tests/`.
- **Сайт:** `frontend/package.json`, `frontend/tsconfig.json`, `frontend/vite.config.ts`, `frontend/index.html`, `frontend/vercel.json`, `frontend/src/`.

## Tasks

- [x] T1 — Нест кардани файлҳои кӯҳна, сохтани workspaces, фармонҳои реша, TypeScript, ESLint (бо манъи матни рост дар JSX) ва Vitest · AC: 001-AC24 · files: package.json, package-lock.json, tsconfig.base.json, eslint.config.js, .nvmrc, .gitignore, backend/package.json, backend/tsconfig.json, backend/vitest.config.ts, frontend/package.json, frontend/tsconfig.json, frontend/vite.config.ts, frontend/index.html, BACKEND/app.js, FRONTENT/app.js
- [x] T2 — Хондани танзимҳо бо Zod ва қатъ бо номи танзими гумшуда · AC: 001-AC29 · files: backend/src/core/config.ts, backend/tests/config.test.ts
- [x] T3 — Муҳофизи базаи тестӣ (D5) ва омодасозии он пеш аз ҳамаи тестҳо; тестҳо дар база пайдарпай мераванд · AC: 001-AC30, 001-AC31 · files: backend/tests/support/test-database.ts, backend/tests/support/global-setup.ts, backend/tests/test-database.test.ts, backend/vitest.config.ts
- [x] T4 — Схема, migration-и аввал (бо `STORAGE EXTERNAL` барои `MediaBlob.data`) ва скрипти `prepare-db` бо тоза кардани махфиёт аз қайдҳо; `architecture.md` ба `schema.prisma` ишора мекунад · AC: 001-AC25, 001-AC26, 001-AC36 · files: backend/prisma.config.ts, backend/prisma/schema.prisma, backend/prisma/migrations/, backend/src/prepare-db.ts, backend/src/core/redact.ts, backend/tests/database.test.ts, tz/architecture.md
- [x] T5 — Express, хатоҳо, `/api/health` ва оғози сервер · AC: 001-AC27, 001-AC28 · files: backend/src/app.ts, backend/src/server.ts, backend/src/core/prisma.ts, backend/src/core/errors.ts, backend/src/modules/health/health.routes.ts, backend/tests/health.test.ts
- [x] T6 — Нигоҳдории интихоб, се забон ва санҷиши пуррагии тарҷума · AC: 001-AC14, 001-AC15, 001-AC16, 001-AC17, 001-AC22, 001-AC35 · files: frontend/src/shared/lib/preferences.ts, frontend/src/shared/i18n/index.ts, frontend/src/locales/tg/shell.json, frontend/src/locales/ru/shell.json, frontend/src/locales/en/shell.json, frontend/src/shared/i18n/i18n.test.tsx, frontend/src/shared/i18n/locales.test.ts
- [x] T7 — Рангҳо, намуди равшан ва торик · AC: 001-AC18, 001-AC19, 001-AC20, 001-AC21, 001-AC22, 001-AC35 · files: frontend/src/styles/theme.css, frontend/src/shared/theme/theme.ts, frontend/src/shared/theme/theme.test.tsx, frontend/src/styles/theme.test.ts
- [x] T8 — Меню ва «Бештар», ҷойгирии се андоза, «Асосӣ», «Тавсияҳо», «Саҳифа дастрас нест», сарлавҳаи варақа · AC: 001-AC1, 001-AC2, 001-AC3, 001-AC4, 001-AC5, 001-AC6, 001-AC7, 001-AC8, 001-AC9, 001-AC23, 001-AC34 · files: frontend/src/main.tsx, frontend/src/app/router.tsx, frontend/src/app/layout.tsx, frontend/src/app/menu.ts, frontend/src/app/more-menu.tsx, frontend/src/app/suggestions.tsx, frontend/src/app/home-page.tsx, frontend/src/app/not-found-page.tsx, frontend/src/app/shell.test.tsx, frontend/src/app/brand.test.ts
- [x] T9 — Санҷиши сервер ва паёмҳои ҳолат · AC: 001-AC10, 001-AC11, 001-AC12, 001-AC13 · files: frontend/src/shared/server-status/use-server-status.ts, frontend/src/shared/server-status/server-status-banner.tsx, frontend/src/shared/server-status/server-status.test.tsx, frontend/src/app/layout.tsx, frontend/vite.config.ts
- [x] T10 — `npm run dev` бо як фармон ва `README.md`: насб, ду базаи маҳаллӣ, танзимҳо, фармонҳо, тартиби илова кардани модул, матн ва банди меню · AC: 001-AC24 · files: package.json, backend/package.json, README.md
- [x] T11 — Нашр: `render.yaml` (танҳо `plan: free`), `vercel.json`, пайвасти хидматҳо ва санҷиши линки ҷамъиятӣ, аз ҷумла гузаштани 15 МБ · AC: 001-AC9, 001-AC32, 001-AC33 · files: render.yaml, frontend/vercel.json, README.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 001-AC1 | T8 | browser walk дар 1280 px: меню, мӯҳтаво, «Тавсияҳо» |
| 001-AC2 | T8 | test `[001-AC2] shows only enabled menu items` |
| 001-AC3 | T8 | test `[001-AC3] opens the page and marks the item active` |
| 001-AC4 | T8 | test `[001-AC4] More opens language and theme choices` |
| 001-AC5 | T8 | test `[001-AC5] empty suggestions message` + browser walk дар 1280 px |
| 001-AC6 | T8 | test `[001-AC6] empty home message` |
| 001-AC7 | T8 | test `[001-AC7] unknown address shows unavailable page with home link` |
| 001-AC8 | T8 | browser walk дар 360, 768 ва 1279 px: бе варақзании уфуқӣ, ҳамаи бандҳо пахш мешаванд |
| 001-AC9 | T8, T11 | test `[001-AC9] shell renders without a session` + browser walk дар линки ҷамъиятӣ, равзанаи хусусӣ |
| 001-AC10 | T9 | test `[001-AC10] waking message after 3 s on silence and on error answer` |
| 001-AC11 | T9 | test `[001-AC11] message disappears after a valid answer` |
| 001-AC12 | T9 | test `[001-AC12] failure and retry button after 90 s` |
| 001-AC13 | T9 | test `[001-AC13] retry restarts both timers` |
| 001-AC14 | T6 | test `[001-AC14] first visit is Tajik` |
| 001-AC15 | T6 | test `[001-AC15] switching language updates visible text` + browser walk дар се забон |
| 001-AC16 | T6 | test `[001-AC16] language is restored` |
| 001-AC17 | T6 | test `[001-AC17] every key exists in tg, ru and en` + test `[001-AC17] a missing key is reported by name` |
| 001-AC18 | T7 | test `[001-AC18] first visit is light even when the system is dark` |
| 001-AC19 | T7 | test `[001-AC19] switching theme updates the page` + browser walk дар ҳарду намуд |
| 001-AC20 | T7 | test `[001-AC20] theme is restored` |
| 001-AC21 | T7 | test `[001-AC21] tokens are neutral except one blue accent` |
| 001-AC22 | T6, T7 | test `[001-AC22] blocked storage falls back and keeps the choice until close` |
| 001-AC23 | T8 | test `[001-AC23] Lahza in the menu and the tab title` |
| 001-AC24 | T1, T10 | command walk: нусхаи нави репозиторий, қадамҳои README, `npm run dev`, сайт ва `/api/health` кушода мешаванд |
| 001-AC25 | T4 | test `[001-AC25] every wave 1 object is stored and read back` дар базаи холӣ |
| 001-AC26 | T4 | test `[001-AC26] failed preparation exits non-zero with the reason and no address, name or password` |
| 001-AC27 | T5 | test `[001-AC27] health reports server and database` |
| 001-AC28 | T5 | test `[001-AC28] database down gives 503 without connection details` |
| 001-AC29 | T2 | test `[001-AC29] missing setting stops the server and prints only its name` |
| 001-AC30 | T3 | test `[001-AC30] tests run in the test database` + command walk: як тести қасдан ноком рамзи ғайрисифр медиҳад |
| 001-AC31 | T3 | test `[001-AC31] refuses a missing, equal, remote or wrongly named test database` |
| 001-AC32 | T11 | browser walk дар линки ҷамъиятӣ + API scenario `GET https://<сайт>/api/health` = 200 |
| 001-AC33 | T11 | browser walk: `https://<сайт>/menyu-nest` рост кушода ва нав карда мешавад |
| 001-AC34 | T8 | browser walk дар 1279 px: «Тавсияҳо» нест, дар 1280 px ҳаст |
| 001-AC35 | T6, T7 | test `[001-AC35] corrupt choice falls back and is overwritten by the next choice` |
| 001-AC36 | T4 | test `[001-AC36] preparing a database with data keeps the rows` |

Must NOT:

- Номи Instagram: test `[001-AC23] no Instagram name in the site`, ки `frontend/src` ва `index.html`-ро мехонад.
- Роҳи хондани маълумот: дар `[001-AC27]` ҳар `/api/*`-и дигар `404` медиҳад.
- Тест ва базаи нашршуда: `[001-AC31]`.
- Парол ва суроға: `[001-AC26]`, `[001-AC28]`, `[001-AC29]`. Пеш аз ҳар commit `.env` дар рӯйхат нест.
- Хидмати пулакӣ: `plan: free` дар `render.yaml`, Vercel Hobby.

## Risks

- **Аккаунтҳои нашр.** T11 аккаунтҳои Render ва Vercel ва иҷозати push-ро талаб мекунад. Агент аккаунт сохта наметавонад ва паролро намебинад: `DATABASE_URL`-ро Амрулло худаш дар Render мегузорад. Агар ин дер шавад, T1–T10 тайёр мемонанд, AC32 ва AC33 кушода.
- **Нашр пеш аз merge.** Барои исботи AC32 ва AC33 Render муваққатан ба шохаи 001 пайваст мешавад ва дар Vercel версияи ҳамин шоха ҷамъиятӣ карда мешавад. Баъди merge ҳарду ба `main` мегузаранд.
- **15 МБ тавассути Vercel.** Дар T11 файли 15 МБ ба `/api/health` бо `POST` фиристода мешавад: `404`-и JSON аз сервери мо маънои гузаштанро дорад, `413` аз Vercel маънои манъро. Ин танҳо санҷиши аввал аст, исботи пурра дар 004. Натиҷа ба Log навишта мешавад.
- **Базаи маҳаллӣ.** T3–T5 ба PostgreSQL-и компютер ва файли `backend/.env` ниёз доранд. Ормон пеш аз оғоз ду база (`lahza` ва `lahza_test`) ва ин файлро месозад.
- **Windows ва ҳарфҳои калон.** `BACKEND/` аввал аз git ва диск пурра нест мешавад, баъд `backend/` сохта мешавад, вагарна дар Linux-и Render номи папка нодуруст мемонад. Санҷиш: `git ls-files` танҳо `backend/`-ро нишон диҳад.
- **`prisma` 8.** Насб бе версия Prisma-ро вайрон мекунад (ADR-0001). `npm ci` истифода мешавад.
- **Пароли фошшудаи база.** Суроғаи базаи Render дар шохаи `amrullo` кушода аст, Ормон инро барои лоиҳаи таълимӣ қабул кардааст. Агар додаҳо пеш аз экзамен гум шаванд, аввал ҳаминро санҷидан лозим.

## Log
- 2026-12-23 — сохта шуд. Версияҳои китобхонаҳо дар папкаи муваққатӣ якҷоя санҷида шуданд: насб, 13 ҷадвал, build ва як тест гузаштанд.
- 2026-12-23 — тасдиқи Ормон.
- 2026-12-23 — тартиб: `backend/.env`-ро Ормон баъди T1 месозад, на пештар. Дар Windows `backend` ва `BACKEND` як папка аст, ва T1 онро нест мекунад. Пеш аз нест кардан санҷидан лозим, ки дар он `.env` набошад.
- 2026-12-23 — T1–T10 иҷро шуданд. Нишонаҳо дар охир якҷоя гузошта шуданд: фармонҳои реша танҳо баъди T8 пурра гузаштанд. Илова: `app/app.tsx`, `app/brand.ts`, `app/item-style.ts`, `tests/support/setup-env.ts`, `tsconfig.build.json`; `theme.test.ts` ба ҷои `.tsx`.
- 2026-12-23 — тестҳо дар PostgreSQL-и муваққатӣ (порти 55432) рафтанд, на дар базаҳои Ормон. Нусхаи тоза: `npm ci`, `build`, `npm run dev` гузаштанд. Бадани 15 МБ танҳо ба сервери маҳаллӣ санҷида шуд (404 JSON), тавассути Vercel не.
- 2026-12-24 — бо хоҳиши Ормон: коди сервер ва сайт барои навомӯзон содда навишта шуд (рафтор ҳамон, тестҳои пештара тағйир наёфтанд), намуд ба веб-Instagram наздик шуд дар доираи AC21 ва R-050. Илова: `app/side-menu.tsx`, `shared/ui/empty-state.tsx`, `app/more-menu.test.tsx`, ранги `--on-accent`. «Бештар» бо пахши берун пӯшида мешавад.
- 2026-12-24 — T11: сервер дар Render кор мекунад (`https://lahza-api-ntaj.onrender.com/api/health` = 200, база ok). Хидмат на бо Blueprint, балки дастӣ аз линки ҷамъиятии репозиторий сохта шуд, чунки репозиторий дар аккаунти Ормон аст; auto-deploy нест.
- 2026-12-24 — Ормон: Vercel дар охир сохта мешавад, корҳои дигар пеш мераванд. То он вақт T11, AC32, AC33 ва қисми линки ҷамъиятии AC9 кушодаанд; гузаштани 15 МБ аз Vercel (муҳим барои 004) санҷида нашудааст.
- 2026-12-24 — `/aw:verify`: 51 тест, typecheck, lint, build гузаштанд; чор санҷишгар. Ислоҳ: сайт порти `PORT`-ро аз `backend/.env` мегирад (AC24); тести «ҳамон база» илова шуд (AC31).
- 2026-12-24 — бо хоҳиши Ормон эродҳои хурди ревю ислоҳ шуданд: `PORT=`-и холӣ, `%` дар пароли база, lint барои `aria-label`/`title`, тестҳои AC11, AC13, AC17, AC21 мустаҳкамтар; AC22 дар браузер санҷида шуд. 58 тест, typecheck, lint, build гузаштанд.
