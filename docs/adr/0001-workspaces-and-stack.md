# ADR-0001: Як репозиторий бо npm workspaces ва версияҳои дақиқи китобхонаҳо

- **Status:** accepted
- **Date:** 2026-12-23

*Навсозӣ 2026-12-24: сайт аз Vite ва React Router ба Next.js гузашт, ниг. [ADR-0004](0004-nextjs.md).*

## Context
Сайт ва сервер дар як репозиторий мебошанд (R-080). Се нафар бо ҳамон фармонҳо кор мекунанд, ва `workflow.config.json` фармонҳоро аз реша иҷро мекунад.
Санҷиши 2026-12-23 нишон дод, ки навтарин версияҳо ба ҳам мувофиқ нестанд: `prisma` 8.0.1 аст, `@prisma/client` ва `@prisma/adapter-pg` бошанд 7.10.1; `typescript-eslint` 8.77 TypeScript-ро танҳо то 6.1 қабул мекунад, навтаринаш 7.1.2 аст.

## Decision
`backend` ва `frontend` npm workspaces мебошанд, бо як `package-lock.json` дар реша. Версияҳо бе `^` навишта мешаванд. Prisma 7.10.1 ва TypeScript 6.0 мегирем. Node 24.
Сервер: Express, Prisma бо `@prisma/adapter-pg`, Zod, Vitest, Supertest. Сайт: Vite, React, React Router, i18next, Tailwind, lucide-react (нишонаҳо), Vitest, Testing Library.

## Alternatives considered
- **Навтарин версияи ҳама чиз** — `prisma` ва `@prisma/client` версияҳои гуногун мешаванд, ESLint бо TypeScript 7 дастгирӣ намешавад.
- **Ду папка бо ду lock-файл** — ду насб, ва версияҳо аз ҳам дур мешаванд.
- **pnpm ё Turborepo** — барои ду барнома ва се рӯз фоида надорад.

## Consequences
Як `npm ci` ҳамаро насб мекунад. `npm install prisma` бе версия манъ аст: он 8-ро меорад. TanStack Query-ро аввалин функсияе илова мекунад, ки додаҳои сервер мехонад.
