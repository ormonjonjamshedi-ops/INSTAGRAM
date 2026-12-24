## Чӣ ва чаро
Устод Next.js-ро талаб кард. Сайт аз Vite ва React Router ба **Next.js 16 (App Router)** гузашт. Барои корбар ҳеҷ чиз иваз нашуд. Сервери Express ва база даст нахӯрдаанд.

## Чӣ хел
- `frontend/src/app/` акнун суроғаҳои Next.js аст: ҳар папка як саҳифа. Меню ва чорчӯба дар `frontend/src/shell/`.
- `/api/...`-ро `next.config.ts` ба Express мегузаронад: дар компютер ба `PORT` аз `backend/.env`, дар Vercel ба Render ё `API_URL`.
- Экрани аввал логотип аст, забон ва намуд баъд дар браузер хонда мешаванд, барои ҳамин хатои hydration нест.
- Қарор: `docs/adr/0004-nextjs.md`.

## Санҷиш
| AC | Ҳолат | Далел |
|---|---|---|
| AC1 `npm run dev` | ⚠️ | дар портҳои дигар санҷида шуд |
| AC2 саҳифаҳо | ⚠️ | `[025-AC2]`, браузер |
| AC3 меню | ⚠️ | `[024-AC3]`, браузер |
| AC4 суроғаи номаълум | ⚠️ | `[001-AC7]`, браузер |
| AC5 меҳмон ва даромадан | ⚠️ | `[002-AC14]`–`[002-AC16]`, `[025-AC5]`, браузер |
| AC6 `/api` | ✅ | `[025-AC6]`, `[001-AC24]` |
| AC7 забон ва намуд | ⚠️ | `[025-AC7]`, браузер |
| AC8 санҷишҳо | ✅ | сайт 102, сервер 55, typecheck, lint, build |

⚠️ — скриншот нест (`verify.screenshots: none`). Тафсил: `changes/025-nextjs/evidence.md`.

## Фарқ аз план ва нашудааст
- ↔ T1–T3 бо як commit.
- ↔ Дар тестҳои кӯҳна танҳо роҳи кушодани саҳифа иваз шуд.
- Нашр дар Vercel санҷида нашудааст.

## Чӣ хел дастӣ санҷидан
1. `npm install`, баъд `npm run dev`.
2. <http://localhost:5173>: даромадан, ҳамаи бандҳои меню, «Бештар» → забон ва намуд.
3. Саҳифаро нав кунед (F5): ҳамон саҳифа, забон ва намуд мемонанд.

## Хавфҳо
- Аввал 023, баъд ин PR.
- Баъди merge ҳама `git pull` ва `npm install` мекунанд. Саҳифаи нав: `frontend/src/app/(site)/<суроға>/page.tsx`, линк: `next/link`.
- Дар Vercel: папкаи асосӣ `frontend`, Framework: Next.js.

## Файлҳо
- **Танзим:** `frontend/next.config.ts`, `server-address.ts`, `postcss.config.mjs`, `vitest.config.ts`, `tsconfig.json`.
- **Сайт:** `frontend/src/app/`, `frontend/src/shell/`, `frontend/src/features/auth/`.
- **Тест:** `frontend/src/test/`, `frontend/src/proxy.test.ts`.
- **Ҳуҷҷатҳо:** `README.md`, `tz/architecture.md`, `CLAUDE.md`, `docs/adr/`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
