---
status: approved
change: "027"
spec: changes/027-email-code/spec.md
created: 2026-12-26
---

# 027 — План: рамзи тасдиқ ба email

## Approach

Сервер барои ҳар email як сатр дар ҷадвали нави `EmailCode` дорад: hash-и рамз, вақт ва шумораи хатоҳо. Мактубро як функсияи хурд бо `fetch` ба Brevo мефиристад. Дар сайт саҳифаи бақайдгирӣ се қадам мешавад, даромадан ва қадамҳои баъдина тағйир намеёбанд. Агар танзими почта набошад, ҳама чиз мисли пештара мемонад, барои ҳамин merge-и ин кор сайти ҳозираро иваз намекунад, то калид дар Render гузошта шавад.

## Decisions

- D1 — **Танзимҳо:** `BREVO_API_KEY` ва `MAIL_FROM`. Рамз танҳо вақте лозим аст, ки ҳарду ҳастанд. Агар яке бошад ва дигаре не, сервер бо хатои фаҳмо сар намешавад, то танзими нимкора ноаён намонад.
- D2 — **Мактуб** бо `POST https://api.brevo.com/v3/smtp/email`, бо маҳдудияти 10 сония. SMTP не: Render-и ройгон онро мебандад. Дар хато танҳо рақами ҷавоби Brevo ба қайд меравад, бе email ва рамз.
- D3 — **`createApp(db, appOrigin, sendMail?)`.** Дар тестҳо ба ҷойи Brevo функсияи сохта меистад. Бе он рамз хомӯш аст, пас ҳамаи тестҳои мавҷуда бетағйир мемонанд.
- D4 — **Рамз** аз `crypto.randomInt`, 6 рақам бо сифрҳои аввал. Дар база бо ҳамон `hashPassword`, ки парол дорад: hash-и оддии 6 рақамро зуд ёфтан мумкин аст.
- D5 — **Як сатр барои як email.** Рамзи нав кӯҳнаро иваз мекунад, пас ҳамеша танҳо охирин кор мекунад. Сатрҳои кӯҳна ҳангоми фиристодани навбатӣ тоза мешаванд.
- D6 — **Хатоҳо** пеш аз санҷиши рамз дар як UPDATE ҳисоб мешаванд, мисли даромадан (002-AC10): даҳ дархости ҳамзамон ҳам зиёда аз 5 кӯшиш намедиҳад.
- D7 — **Рамз ду бор фиристода мешавад:** дар қадами 2 барои санҷиш, дар қадами 3 ҳамроҳи форма. Сервер онро ҳангоми сохтани аккаунт аз нав месанҷад ва дар ҳамон transaction нест мекунад, пас қадами 2-ро гузашта аккаунт сохтан мумкин нест.
- D8 — **Агар мактуб нарасад,** сатр нест мешавад, то 60 сония интизорӣ лозим нашавад (AC9).
- D9 — **Сайт** аз `GET /api/auth/options` мефаҳмад, ки рамз лозим аст ё не. Майдони рамз `autocomplete="one-time-code"` ва клавиатураи рақамӣ дорад.

## Contracts

```prisma
model EmailCode {
  email      String   @id
  codeHash   String
  sentAt     DateTime
  expiresAt  DateTime // 10 дақиқа, баъди рамзи дуруст 30
  tries      Int      @default(0)
  hourStart  DateTime // аз кай ҳисоби 5 рамз сар шуд
  sentInHour Int      @default(1)
}
```

```text
GET  /api/auth/options                            200 { emailCode: boolean }
POST /api/auth/email-code        { email, language }  200 { waitSec: 60 }
                                 400 · 409 EMAIL_TAKEN · 429 TOO_SOON { waitSec } · 502 MAIL_FAILED
POST /api/auth/email-code/check  { email, code }  204   400 WRONG_CODE, CODE_EXPIRED
POST /api/auth/register          { …, code? }     201   400 WRONG_CODE, CODE_EXPIRED · 409 (мисли пештара)
Бе танзими почта: email-code 404, register мисли пештара
```

## Files

- **Нав:** `backend/src/core/mail.ts`, `backend/src/modules/auth/email-code.service.ts`, як migration, `backend/tests/email-code.test.ts`, `frontend/src/features/auth/{register-steps,email-code.test}.tsx`.
- **Тағйир:** `schema.prisma`, `core/config.ts`, `app.ts`, `server.ts`, `auth.routes.ts`, `auth.rules.ts`, `render.yaml` (танҳо номи танзимҳо), `register-page.tsx`, `use-me.ts`, `locales/{tg,ru,en}/{auth,form}.json`, `README.md`.

## Tasks

- [x] T1 — Ҷадвали `EmailCode`, танзимҳо ва фиристодани мактуб · AC: 027-AC10, 027-AC12 · files: backend/prisma/, backend/src/core/config.ts, backend/src/core/mail.ts, render.yaml, backend/tests/config.test.ts
- [x] T2 — Фиристодан ва санҷиши рамз дар сервер, ҳудудҳо · AC: 027-AC1, 027-AC4, 027-AC5, 027-AC6, 027-AC7, 027-AC8, 027-AC9, 027-AC12 · files: backend/src/modules/auth/, backend/src/app.ts, backend/src/server.ts, backend/tests/email-code.test.ts
- [x] T3 — Бақайдгирӣ бо рамз ва бе он · AC: 027-AC3, 027-AC4, 027-AC10, 027-AC11 · files: backend/src/modules/auth/, backend/tests/email-code.test.ts
- [x] T4 — Се қадам дар сайт, се забон · AC: 027-AC1, 027-AC2, 027-AC3, 027-AC5, 027-AC7, 027-AC8, 027-AC9, 027-AC10, 027-AC13 · files: frontend/src/features/auth/, frontend/src/locales/
- [ ] T5 — Роҳ дар браузер, як мактуби воқеӣ ба почтаи Ормон, README ва evidence · AC: 027-AC1, 027-AC3, 027-AC13 · files: README.md, changes/027-email-code/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 027-AC1 | T2, T4, T5 | тест `[027-AC1] …` сервер ва сайт; мактуби воқеӣ |
| 027-AC2 | T4 | тест `[027-AC2] …` |
| 027-AC3 | T3, T4, T5 | тест `[027-AC3] …`: рамз дубора кор намекунад; браузер |
| 027-AC4 | T2, T3 | тест `[027-AC4] …`: бе рамз, нодуруст, рамзи email-и дигар |
| 027-AC5 | T2, T4 | тест `[027-AC5] …`: 10 ва 30 дақиқа |
| 027-AC6 | T2 | тест `[027-AC6] …`: даҳ кӯшиши ҳамзамон |
| 027-AC7 | T2, T4 | тест `[027-AC7] …`: 60 сония, 5 дар як соат, рамзи кӯҳна |
| 027-AC8 | T2, T4 | тест `[027-AC8] …`: мактуб нарафтааст |
| 027-AC9 | T2, T4 | тест `[027-AC9] …` |
| 027-AC10 | T1, T3, T4 | тест `[027-AC10] …`; ҳамаи тестҳои `[002-…]` бетағйир |
| 027-AC11 | T3 | тест `[027-AC11] …` |
| 027-AC12 | T1, T2 | тест `[027-AC12] …`: база, ҷавоб ва қайдҳо |
| 027-AC13 | T4, T5 | санҷиши забонҳо; браузер 360 px ва 1280 px, равшан ва торик |

## Risks

- **Имтиҳон имрӯз аст.** То калид дар Render нест, сайт мисли пештара кор мекунад. Агар рӯзи намоиш мактуб нарасад, калидро аз Render гирифтан кифоя аст.
- **«Спам».** Бе домени худӣ Brevo фиристандаро ба `@brevosend.com` иваз мекунад, ва мактуб метавонад ба «Спам» афтад. Дар қадами рамз инро менависем.
- **300 мактуб дар як рӯз.** Касе бо email-ҳои бисёр онро тамом карда метавонад, он гоҳ бақайдгирӣ то рӯзи дигар ё то гирифтани калид кор намекунад. Ҳудуд барои ҳар одам дақиқ нест, чунки дархостҳо аз Vercel меоянд.
- **Кори дастии Ормон:** аккаунти Brevo, тасдиқи фиристанда, калид дар Render, Deploy.

## Log
- 2026-12-26 — сохта шуд.
- 2026-12-26 — Ормон тасдиқ кард («approve»), бо ҳамаи пешниҳодҳои `[ASSUMPTION]`.
- 2026-12-26 — T1–T4 тайёр. Дар тестҳои сайт ба сервери сохта як сатри `/auth/options` илова шуд, матни тестҳои `[002-…]` тағйир наёфт.
- 2026-12-26 — агар сервер аз сайт кӯҳнатар бошад (Vercel худаш нашр мешавад, Render дастӣ), `options` 404 медиҳад, ва сайт бе рамз кор мекунад.
