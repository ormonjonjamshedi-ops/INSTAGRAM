# ADR-0004: Сайт бо Next.js, сервер бо Express мемонад

- **Status:** accepted
- **Date:** 2026-12-24

## Context
Устод Next.js-ро талаб кардааст (Ормон, 2026-12-24). Сайт бо Vite ва React Router сохта шудааст (ADR-0001). ТЗ (R-080) React ва Node.js-ро дар папкаҳои `frontend` ва `backend` мехоҳад.

## Decision
`frontend/` ба Next.js 16 (App Router) мегузарад. Саҳифаҳо дар браузер кор мекунанд (`'use client'`), API дар Express мемонад. Next.js `/api/...`-ро бо `rewrites` ба Express мегузаронад, пас ADR-0002 ва cookie бетағйиранд.

## Alternatives considered
- **Vite мемонад** — осонтар, вале ба талаби устод мувофиқ нест.
- **API ҳам ба Next.js мегузарад** — R-080-ро вайрон мекунад, коди 002 аз нав навишта мешавад, то экзамен вақт нест.
- **Маълумот дар сервери Next.js гирифта шавад (Server Components)** — забон, намуд ва сессия дар браузеранд, иваз кардани ҳамааш хатарнок аст.

## Consequences
Папкаи `src/app/` акнун суроғаҳои Next.js аст, файлҳои пештараи он ба `src/shell/` мегузаранд. `frontend/vercel.json` лозим намешавад. Vite танҳо барои Vitest мемонад.
