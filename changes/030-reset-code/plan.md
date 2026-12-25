---
status: approved
change: "030"
spec: changes/030-reset-code/spec.md
created: 2026-12-26
---

# 030 — План

## Decisions

- D1 — Рамзҳо дар `EmailCode` бо калиди `reset:<email>` меистанд: онҳо бо рамзи бақайдгирӣ омехта намешаванд, ва ҳамон санҷишҳо кор мекунанд.
- D2 — Барои email-и номаълум низ сатр бо рамзи тасодуфӣ навишта мешавад, вале мактуб намеравад: ҳамаи ҷавобҳо якхела мемонанд.
- D3 — Ҷавоб пеш аз фиристодани мактуб меравад, то аз вақт чизе фаҳмида нашавад.
- D4 — Дар сайт қадамҳои email ва рамз аз `register-steps.tsx` истифода мешаванд. Саҳифаи `/reset-password` нест карда мешавад.

## Contracts

```
POST /api/auth/reset           { email, language } → 200 { waitSec } | 429 TOO_SOON
POST /api/auth/reset/check     { email, code } → 204 | 400 WRONG_CODE | 400 CODE_EXPIRED
POST /api/auth/reset/password  { email, code, newPassword } → 204 | 400
```

## Tasks

- [x] T1 — Сервер · AC: 030-AC1, 030-AC2, 030-AC3, 030-AC4, 030-AC5, 030-AC6 · files: backend/src/modules/auth/, backend/prisma/, backend/tests/password-reset.test.ts
- [x] T2 — Сайт · AC: 030-AC1, 030-AC2, 030-AC3, 030-AC4 · files: frontend/src/features/auth/, frontend/src/app/, frontend/src/locales/
- [x] T3 — Браузер, README, evidence · AC: 030-AC1, 030-AC3 · files: README.md, changes/030-reset-code/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 030-AC1 … AC6 | T1, T2 | тестҳои `[030-ACn]` + браузер |

## Log
- 2026-12-26 — сохта шуд.
