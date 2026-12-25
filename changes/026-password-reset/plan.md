---
status: approved
change: "026"
spec: changes/026-password-reset/spec.md
created: 2026-12-26
---

# 026 — План

## Approach

Дар сервер се роҳи нав дар `modules/auth/reset.routes.ts` ва фиристодани мактуб дар `core/mail.ts`, бо HTTP, чунки Render-и ройгон SMTP-ро мебандад. Китобхонаи нав лозим нест. Дар сайт ду саҳифаи нав мисли саҳифаи даромадан.

## Decisions

- D1 — Токен 32 байти тасодуфӣ, дар база SHA-256. Дар суроға он баъди `#` меистад: браузер ин қисмро ба ҳеҷ сервер намефиристад.
- D2 — Ҷавоби дархост дарҳол меравад, ҷустуҷӯ ва фиристодан баъд аз он: аз вақти ҷавоб чизе фаҳмида намешавад.
- D3 — Сатри ҷадвал то як соат мемонад, то 3 мактубро ҳисоб кунем. Линки кӯҳна бо `expiresAt = ҳозир` бекор мешавад. Сатри `User` қулф мешавад, то дархостҳои якбора аз ҳад нагузаранд.
- D4 — Мактуб танҳо матн аст: хидмат линкро ба линки ҳисобкунаки худ иваз намекунад.
- D5 — Танзимҳо: `BREVO_API_KEY` ва `MAIL_FROM`, танҳо дар env.

## Contracts

```
GET  /api/auth/reset           200 { enabled }
POST /api/auth/reset           { email, language } → 204 | 400 | 404 (хомӯш)
POST /api/auth/reset/password  { token, newPassword } → 204 | 400 RESET_LINK_INVALID
```

Migration: `20261226100000_password_reset`, танҳо ҷадвали нав.

## Tasks

- [x] T1 — Ҷадвал, мактуб ва роҳҳои сервер · AC: 026-AC2, 026-AC3, 026-AC4, 026-AC5, 026-AC6, 026-AC7, 026-AC8 · files: backend/prisma/, backend/src/core/mail.ts, backend/src/core/config.ts, backend/src/modules/auth/, backend/src/app.ts, backend/src/server.ts, backend/tests/password-reset.test.ts
- [x] T2 — Линк ва ду саҳифа бо се забон · AC: 026-AC1, 026-AC5, 026-AC6, 026-AC8, 026-AC9 · files: frontend/src/app/, frontend/src/features/auth/, frontend/src/locales/
- [x] T3 — Санҷиш дар браузер, README, `render.yaml`, evidence · AC: 026-AC9 · files: README.md, render.yaml, changes/026-password-reset/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 026-AC1 | T2 | test `[026-AC1]` + браузер |
| 026-AC2 | T1 | test `[026-AC2]` + мактуби воқеӣ баъди калид |
| 026-AC3 | T1 | test `[026-AC3]` |
| 026-AC4 | T1 | test `[026-AC4]` |
| 026-AC5 | T1, T2 | тестҳои `[026-AC5]` + браузер |
| 026-AC6 | T1, T2 | тестҳои `[026-AC6]` |
| 026-AC7 | T1 | test `[026-AC7]` |
| 026-AC8 | T1, T2 | тестҳои `[026-AC8]` |
| 026-AC9 | T2, T3 | test `[026-AC9]` + браузер |

## Risks

- Мактуб метавонад ба «Спам» афтад: домени худӣ нест.
- Ҳад 300 мактуб дар як рӯз барои ҳама якҷоя аст.

## Log
- 2026-12-26 — сохта шуд, Ормон қоидаҳоро бо «утверждаю» тасдиқ кард.
- 2026-12-26 — T1–T3 иҷро шуданд. ↔ Ҳарду саҳифа барои корбари даромада ҳам кушода мешаванд: линки мактубро метавон дар браузере кушод, ки дар он аккаунти дигар даромадааст.
- 2026-12-26 — `main` бо 027 (рамзи email) гирифта шуд. ↔ Фиристандаи мактуб яке мемонад, аз 027 (`brevoMail`, `config.mail`); D4 ва D5 аз рӯи он. Рақами CR 025 шуд, migration баъди `20261226090000_email_code` меистад.
