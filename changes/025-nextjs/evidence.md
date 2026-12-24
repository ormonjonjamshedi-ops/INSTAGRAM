---
status: review
change: "025"
---

# 025 — Evidence

## Evidence
<!-- Status cell starts with ✅ (proven), ⚠️ (done, not verified) or ❌ (not done). -->
| AC | Status | Evidence |
|---|---|---|
| 025-AC1 | ⚠️ | 2026-12-24: `next dev` ва сервер дар портҳои 5174 ва 3100 кор карданд, `/api/health` ҷавоб дод; фармони `npm run dev` дар 5173 ҳанӯз иҷро нашудааст, порт бо барномаи кӯҳнаи Ормон банд аст |
| 025-AC2 | ⚠️ | даҳ тести `[025-AC2]` гузаштанд; браузер 2026-12-24: 9 саҳифа бо меню ва бо кушодани мустақим, 360 px; скриншот нест (`verify.screenshots: none`) |
| 025-AC3 | ⚠️ | тестҳои `[024-AC3]` гузаштанд; браузер 2026-12-24, `dev` ва нашр: гузариш бе боркунии пурра, банди фаъол дуруст; скриншот нест (`verify.screenshots: none`) |
| 025-AC4 | ⚠️ | test `[001-AC7]` гузашт; браузер 2026-12-24: `/nothing/here` → «Саҳифа дастрас нест» бо меню; скриншот нест (`verify.screenshots: none`) |
| 025-AC5 | ⚠️ | тестҳои `[002-AC14]`, `[002-AC15]`, `[002-AC16]`, `[025-AC5]` гузаштанд; браузер 2026-12-24: `/reels` → баромадан → «ба қафо» → `/login?next=%2Freels` → даромадан → `/reels`; скриншот нест (`verify.screenshots: none`) |
| 025-AC6 | ✅ | тестҳои `[025-AC6]`, `[001-AC24]` гузаштанд; бо `API_URL` бақайдгирӣ ва даромадан тавассути Next.js; `Origin`-и бегона → 403; Vercel санҷида нашудааст (001, T11) |
| 025-AC7 | ⚠️ | test `[025-AC7]` гузашт; браузер 2026-12-24: русӣ ва торик баъди навсозӣ, дар консол хатои hydration нест; скриншот нест (`verify.screenshots: none`) |
| 025-AC8 | ✅ | 2026-12-24: typecheck 0, lint 0, build 0, сайт 102 тест, сервер 55 тест |

## Checks
- [x] typecheck
- [x] lint
- [x] tests (frontend 102, backend 55)
- [x] build
- [x] review (gate 4): як хатои манъкунанда: тест суроғаи сервериро дар `next.config.ts` дақиқ намесанҷид. Ислоҳ: `434e3f9`. Се камбудии хурд низ ислоҳ шуданд: `20d2045`. Ревюи такрорӣ: хатои манъкунанда нест.

## Deviations
- ↔ T1–T3 бо як commit, байни онҳо сайт кушода намешавад.
- ↔ Тестҳои 001, 002, 023, 024 танҳо роҳи кушодани саҳифаро иваз карданд. `[001-AC24]` `PORT`-ро танҳо аз `backend/.env` месанҷад, на аз терминал: Next.js дар `process.env.PORT` порти худро менависад.
- ↔ Тестҳои `[025-AC6]` ва `src/test/next-navigation.ts` баъди commit-и сурх аз рӯи ревю дақиқтар шуданд.
- ↔ Илова: `devIndicators: false`, `agentRules: false`, расмҳои логотип дар `public/`.

## Must NOT
- Дар `.next/static` пароли база, `DATABASE_URL` ва суроғаи сервер ёфт нашуд. `backend/` иваз нашудааст.

## Not done
- 025-AC1: як бор `npm run dev` дар порти 5173.
- Скриншотҳо: `verify.screenshots: none`.

## Unsure about
- Нашр дар Vercel ва гузаштани файли 15 МБ.

## Optional findings
1. `frontend/src/test/open-site.tsx` — суроғаҳои динамикӣ (`/p/[id]`)-ро намефаҳмад; дар 005 лозим мешавад.
2. `frontend/vercel.json` нест — дар Vercel бояд Framework: Next.js интихоб шавад (дар README навишта шудааст).
