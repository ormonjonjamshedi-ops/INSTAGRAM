---
status: approved
change: "002"
spec: changes/002-auth/spec.md
created: 2026-12-24
---

# 002 — План

## Approach

Аввал сервер: модули `auth` бо бақайдгирӣ, даромадан, баромадан ва иваз кардани парол, ва `requireUser`, ки ҳамаи функсияҳои дигар истифода мебаранд. Ҷадвалҳои `User` ва `Session` аз 001 ҳастанд, migration лозим нест. Баъд сайт: се саҳифа ва муҳофизи роҳҳо, ки меҳмонро ба `/login` мебарад. Ҳар вазифа аввал тести нокомро менависад, баъд кодро.

## Decisions

- D1 — Сессия, cookie ва `scrypt` айнан аз рӯи [architecture.md](../../tz/architecture.md), қисми 8: токени тасодуфии 32 байт дар cookie-и `HttpOnly`, дар база танҳо SHA-256. Китобхонаи нав барои сервер лозим нест.
- D2 — Ҳисоби 5 хато бо як амали атомии база зиёд мешавад, то дархостҳои ҳамзамон онро давр назананд.
- D3 — Барои email-и номаълум ҳам `scrypt` иҷро мешавад, то аз рӯи вақти ҷавоб email-ро фаҳмидан нашавад.
- D4 — `APP_ORIGIN` танзими нав аст, бо қимати пешфарзи `http://localhost:5173`. Дар компютер `.env`-ро дигар кардан лозим нест. Ҳангоми нашр Ормон онро дар Render мегузорад. Cookie вақте `Secure` аст, ки `APP_ORIGIN` бо `https` сар шавад.
- D5 — Дар сайт TanStack Query 5.108.9 илова мешавад, чунки architecture.md онро барои ҳамаи додаҳо муайян кардааст. Калиди `["me"]` корбари ҳозира аст.
- D6 — Шохаи `work/2026-12-24-002-auth` аз шохаи 001 сар мешавад, чунки 001 ҳанӯз ба `main` нарафтааст.
- D7 — Тестҳои каркаси 001 акнун бо корбари даромада мераванд; тести `[001-AC9]` нест мешавад, чунки spec 002 онро бекор мекунад. `/api/me` дар `[001-AC27]` дигар 404 намедиҳад.

## Contracts

```text
POST /api/auth/register  { fullName, username, phone, email, password }  201 { user: Me }
     400 VALIDATION_ERROR, 409 CONFLICT, ҳарду бо fields
POST /api/auth/login     { email, password }                             200 { user: Me }
     401 INVALID_CREDENTIALS · 423 ACCOUNT_LOCKED
POST /api/auth/logout                                                    204
POST /api/auth/password  { currentPassword, newPassword }                204
     400 VALIDATION_ERROR бо fields · 401 UNAUTHENTICATED
GET  /api/me                                                             200 { user: Me } · 401 UNAUTHENTICATED
Дархости тағйирдиҳанда бо Origin-и бегона ё бе Origin                    403 BAD_ORIGIN
```

```ts
type Me = { id: string; fullName: string; username: string; email: string; phone: string };
requireUser(db): RequestHandler                    // backend/src/core/auth.ts, res.locals.user
api<T>(path, options?): Promise<T>                 // frontend/src/shared/api/client.ts, ApiError { status, code, fields }
useMe()                                            // frontend/src/features/auth/use-me.ts
```

Рамзҳои майдон: `REQUIRED`, `INVALID`, `TOO_SHORT`, `USERNAME_TAKEN`, `EMAIL_TAKEN`, `PHONE_TAKEN`, `WRONG_PASSWORD`.

## Files

- **Сервер:** `backend/src/core/auth.ts`, `backend/src/core/origin.ts`, `backend/src/core/config.ts`, `backend/src/app.ts`, `backend/src/modules/auth/`, `backend/tests/auth.test.ts`.
- **Сайт:** `frontend/src/shared/api/client.ts`, `frontend/src/features/auth/`, `frontend/src/locales/*/auth.json`, `frontend/src/app/`.

## Tasks

- [x] T1 — Парол (`scrypt`), сессия, `requireUser`, санҷиши `Origin`, `APP_ORIGIN` ва `GET /api/me` · AC: 002-AC8, 002-AC18, 002-AC19 · files: backend/src/core/auth.ts, backend/src/core/origin.ts, backend/src/core/config.ts, backend/src/app.ts, backend/src/server.ts, backend/src/modules/auth/password.ts, backend/tests/auth.test.ts, backend/tests/health.test.ts
- [x] T2 — Бақайдгирӣ дар сервер бо санҷиши майдонҳо ва майдонҳои банд · AC: 002-AC1, 002-AC2, 002-AC3, 002-AC4, 002-AC5 · files: backend/src/modules/auth/auth.routes.ts, backend/src/modules/auth/auth.rules.ts, backend/tests/auth.test.ts
- [x] T3 — Даромадан, бастани 15 дақиқа, баромадан ва иваз кардани парол дар сервер · AC: 002-AC6, 002-AC7, 002-AC9, 002-AC10, 002-AC11, 002-AC12, 002-AC13 · files: backend/src/modules/auth/auth.routes.ts, backend/tests/auth.test.ts
- [x] T4 — Клиенти API, `useMe`, муҳофизи роҳҳо ва суроғаи баъди даромадан; тестҳои каркас бо корбари даромада · AC: 002-AC14, 002-AC15, 002-AC16 · files: frontend/package.json, package-lock.json, frontend/src/shared/api/client.ts, frontend/src/features/auth/use-me.ts, frontend/src/features/auth/guards.tsx, frontend/src/features/auth/next-path.ts, frontend/src/features/auth/auth.test.tsx, frontend/src/app/app.tsx, frontend/src/app/router.tsx, frontend/src/app/shell.test.tsx
- [x] T5 — Саҳифаҳои `/login` ва `/register` бо хатоҳо, ҳолати сервер ва се забон · AC: 002-AC1, 002-AC2, 002-AC5, 002-AC6, 002-AC7, 002-AC17, 002-AC20 · files: frontend/src/features/auth/login-page.tsx, frontend/src/features/auth/register-page.tsx, frontend/src/features/auth/auth-form.tsx, frontend/src/features/auth/auth.test.tsx, frontend/src/locales/tg/auth.json, frontend/src/locales/ru/auth.json, frontend/src/locales/en/auth.json
- [x] T6 — «Баромадан» дар «Бештар» ва саҳифаи `/settings/account` барои иваз кардани парол; санҷиш дар браузер ва README · AC: 002-AC9, 002-AC12, 002-AC13 · files: frontend/src/app/more-menu.tsx, frontend/src/app/more-menu.test.tsx, frontend/src/features/auth/account-page.tsx, frontend/src/features/auth/auth.test.tsx, README.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 002-AC1 | T2, T5 | test `[002-AC1] registration creates an account and a session` + browser walk |
| 002-AC2 | T2, T5 | test `[002-AC2] bad name, username or password is refused by field` |
| 002-AC3 | T2 | test `[002-AC3] username and email are stored in lower case` |
| 002-AC4 | T2 | test `[002-AC4] bad email or phone is refused by field` |
| 002-AC5 | T2, T5 | test `[002-AC5] taken fields are named, also in a race` |
| 002-AC6 | T3, T5 | test `[002-AC6] login with email and password` + browser walk |
| 002-AC7 | T3, T5 | test `[002-AC7] unknown email, wrong password and username look the same` |
| 002-AC8 | T1 | test `[002-AC8] session lives 7 days and then gives 401` |
| 002-AC9 | T3, T6 | test `[002-AC9] logout ends only this session` + browser walk |
| 002-AC10 | T3 | test `[002-AC10] five wrong passwords lock the account` |
| 002-AC11 | T3 | test `[002-AC11] the count restarts after the lock and after a login` |
| 002-AC12 | T3, T6 | test `[002-AC12] new password ends other sessions` + browser walk |
| 002-AC13 | T3, T6 | test `[002-AC13] wrong old or short new password is refused` |
| 002-AC14 | T4 | test `[002-AC14] guest sees login and then the requested page` + browser walk |
| 002-AC15 | T4 | test `[002-AC15] outside address is ignored` |
| 002-AC16 | T4 | test `[002-AC16] logged-in user leaves login and register` |
| 002-AC17 | T5 | test `[002-AC17] failed sending keeps the text and shows an error` |
| 002-AC18 | T1 | test `[002-AC18] only a hash is stored and nothing secret is returned or logged` |
| 002-AC19 | T1 | test `[002-AC19] foreign origin is refused` |
| 002-AC20 | T5 | test `[002-AC20] login page in three languages` + browser walk |

Must NOT:

- Майдони иловагӣ: `[002-AC2]` бо `role: ADMIN` рад мешавад.
- Калиди сессия: `[002-AC18]` `HttpOnly` ва hash-ро дар база месанҷад.

## Risks

- **База.** Барои кушодани сайт дар компютер PostgreSQL ва `backend/.env` лозиманд. Тестҳо имрӯз дар базаи тестӣ гузаштанд.
- **Нашр.** То дар Render гузоштани `APP_ORIGIN` фиристодани шаклҳо дар сайти ҷамъиятӣ `403` медиҳад. Ин ба T11-и 001 тааллуқ дорад.
- **Аъзои дигар.** Баъди 002 ҳар саҳифаи дохилӣ корбари даромадаро талаб мекунад; тестҳои онҳо бояд `/api/me`-ро ҷавоб диҳанд.

## Log
- 2026-12-24 — сохта шуд.
- 2026-12-24 — T1–T6 иҷро шуданд. Тестҳои T1–T3 дар як commit ва коди онҳо дар як commit меравад, T4–T6 низ ҳамин хел, барои вақт. Илова ба нақша: `frontend/src/shared/api/query-client.ts`; `backend/src/core/errors.ts` (JSON-и вайрон 400 медиҳад, на 500); интихоби забон дар саҳифаҳои меҳмон, чунки менюи «Бештар» барои меҳмон нест.
- 2026-12-24 — санҷиш дар браузер бо базаи маҳаллӣ: бақайдгирӣ бо хато ва дуруст, иваз кардани парол, баромадан, даромадан, навсозии саҳифа; 360 px, намуди торик, се забон.
- 2026-12-24 — бо хоҳиши Ормон: дар ҳамаи майдонҳои парол тугмаи чашм (нишон додан ва пинҳон кардан), тест дар зери `[002-AC6]`.
