---
status: approved
change: "025"
spec: changes/025-nextjs/spec.md
created: 2026-12-24
---

# 025 — План

## Approach

Танҳо асоси сайт иваз мешавад: Vite ва React Router ба Next.js 16 App Router. Коди саҳифаҳо, меню, матнҳо ва намуд мемонанд. Саҳифаҳо дар браузер кор мекунанд, чунки забон ва намуд дар `localStorage` ва корбар дар `/api/me` мебошанд. Сервер ва база даст намехӯранд. Тестҳои мавҷуда исбот мекунанд, ки рафтор ҳамон аст.

## Decisions

- D1 — [ADR-0004](../../docs/adr/0004-nextjs.md): Next.js 16.5.3, API дар Express.
- D2 — Порт 5173 мемонад: `next dev -p 5173`. `APP_ORIGIN`, README ва `workflow.config.json` иваз намешаванд.
- D3 — Файлҳои пештараи `src/app/` ба `src/shell/` мегузаранд, `src/app/` барои суроғаҳои Next.js аст. Дар ҳар `page.tsx` танҳо як сатр: саҳифа аз `features/`.
- D4 — Меню дар `src/app/(site)/layout.tsx` аст ва ҳангоми гузаштан аз саҳифа ба саҳифа аз нав сохта намешавад. `(site)/[...rest]` суроғаи номаълумро бо меню нишон медиҳад.
- D5 — `next.config.ts` PORT-ро танҳо барои суроғаи `rewrites` мехонад. `API_URL` суроғаи нашр аст, пешфарз сервери Render. `NEXT_PUBLIC_` истифода намешавад, то ҳеҷ танзим ба браузер наравад.
- D6 — Экрани аввал дар сервер ва браузер як хел аст (логотипи интизорӣ), интихоби корбар баъди кушода шудан хонда мешавад. Ин хатои hydration-ро пешгирӣ мекунад.
- D7 — Тестҳо дар Vitest мемонанд. Роҳҳои Next.js дар тест бо роутери хурди `src/test/` иваз мешаванд.

## Contracts

```text
src/app/layout.tsx                 <html>, title, нишона, Providers
src/app/login/page.tsx, register/page.tsx
src/app/(site)/layout.tsx          RequireUser + меню + қисми рост
src/app/(site)/<суроға>/page.tsx   як саҳифа аз features/
src/app/(site)/[...rest]/page.tsx  «Саҳифа дастрас нест»
API_URL                            танзими нав дар Vercel, ихтиёрӣ
```

## Tasks

- [x] T1 — Next.js, танзим, `rewrites`, Tailwind, ESLint; нест кардани Vite ва React Router аз сайт · AC: 025-AC1, 025-AC6 · files: package-lock.json, frontend/package.json, frontend/next.config.ts, frontend/postcss.config.mjs, frontend/vitest.config.ts, frontend/tsconfig.json, frontend/vite.config.ts, frontend/index.html, frontend/vercel.json, frontend/src/main.tsx, frontend/src/proxy.test.ts, eslint.config.js, .gitignore
- [x] T2 — `src/shell/`, суроғаҳо дар `src/app/`, меню ва линкҳо бо `next/link` · AC: 025-AC2, 025-AC3, 025-AC4 · files: frontend/src/app/, frontend/src/shell/, frontend/src/features/
- [x] T3 — Муҳофизи саҳифаҳо, даромадан, забон ва намуд бе хатои hydration · AC: 025-AC5, 025-AC7 · files: frontend/src/features/auth/, frontend/src/shared/i18n/index.ts, frontend/src/shell/providers.tsx
- [x] T4 — Ҳамаи тестҳо бо роутери тестӣ, санҷиш дар браузер, ҳуҷҷатҳо · AC: 025-AC8, 025-AC2, 025-AC7 · files: frontend/src/test/, frontend/src/shell/, frontend/src/features/auth/auth.test.tsx, README.md, tz/architecture.md, CLAUDE.md, docs/adr/0002-api-through-vercel.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 025-AC1 | T1 | браузер: `npm run dev`, `localhost:5173` ва `/api/health` |
| 025-AC2 | T2, T4 | test `[025-AC2] every address has its page` + браузер: кушодан ва навсозӣ |
| 025-AC3 | T2 | тестҳои `[024-AC3]` + браузер: гузариш бе боркунии пурра |
| 025-AC4 | T2 | test `[001-AC7]` + браузер |
| 025-AC5 | T3 | тестҳои `[002-AC14]`, `[002-AC15]`, `[002-AC16]` + браузер |
| 025-AC6 | T1 | test `[025-AC6] api requests go to the server from PORT or API_URL` + браузер: даромадан |
| 025-AC7 | T3, T4 | test `[025-AC7] the first screen is the same on the server and in the browser` + браузер: консол |
| 025-AC8 | T4 | `npm run typecheck`, `lint`, `test`, `build` |

## Risks

- **Ҳамкорон.** То merge-и 025 ба `frontend/` даст расондан мумкин нест, вагарна бархӯрд мешавад.
- **Vercel.** Root Directory `frontend` мемонад, Framework акнун Next.js. Гузаштани файли 15 МБ аз `rewrites` ҳанӯз санҷида нашудааст (004).
- **Merge.** 025 аз болои 023 сохта шудааст: аввал 023, баъд 025.

## Log
- 2026-12-24 — сохта шуд.
- 2026-12-24 — ↔ T1–T3 бо як commit: байни онҳо сайт кушода намешавад.
- 2026-12-24 — ↔ Тестҳои 001, 002, 023, 024 танҳо роҳи кушодани саҳифаро иваз карданд (`openSite`), `index.html` → `metadata`. `[001-AC24]` акнун `PORT`-ро танҳо аз `backend/.env` месанҷад: Next.js дар `process.env.PORT` порти худро менависад.
- 2026-12-24 — Илова: `devIndicators: false` (нишонаи Next.js «Бештар»-ро мепӯшонд), `agentRules: false`, расмҳои логотип дар `public/`, `frontend/server-address.ts`.
- 2026-12-24 — Браузер (порти 5174, базаи тестӣ): бақайдгирӣ, баромадан, даромадан, `?next=`, 9 саҳифа бо кушодани мустақим ва бо меню, 360 ва 1280 px, русӣ ва торик, хатои hydration нест.
