# Lahza

Нусхаи таълимии Instagram. Меъморӣ: [tz/architecture.md](tz/architecture.md), талабот: [tz/TZ.md](tz/TZ.md).

## Оғоз дар компютер

Лозим: Node.js 24 ва PostgreSQL.

1. `npm ci`
2. Ду базаи холӣ созед: `lahza` ва `lahza_test`. Базаи тестӣ ҳар бор пурра тоза мешавад.
3. Файли `backend/.env`-ро созед. Он ба git намеравад.

   | Танзим | Ҳатмӣ | Маъно |
   |---|---|---|
   | `DATABASE_URL` | ҳа | `postgresql://КОРБАР:ПАРОЛ@localhost:5432/lahza` |
   | `TEST_DATABASE_URL` | барои тест | танҳо `localhost`, номаш бо `_test` тамом мешавад |
   | `PORT` | не | пешфарз `3000` |

4. `npm run dev` — базаро омода мекунад, сервер (3000) ва сайт (<http://localhost:5173>) якҷоя сар мешаванд.

## Санҷиш

`npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`.

## Илова кардани функсия

- **Сервер:** папкаи `backend/src/modules/<ном>/` бо `<ном>.routes.ts`, `.schema.ts`, `.service.ts`; пайваст дар `backend/src/app.ts` пеш аз `notFound`. Хато: `throw new AppError(status, "CODE")`. База: `prisma()` аз `core/prisma.ts`.
- **Матн:** `frontend/src/locales/{tg,ru,en}/<ном>.json`. Файл худкор бор мешавад. Матн дар компонент хатои lint аст.
- **Саҳифа:** `frontend/src/app/router.tsx`.
- **Банди меню:** дар `frontend/src/app/menu.ts` танҳо `enabled: true` ва `to`-и банди худатонро гузоред.
- **Ранг:** танҳо `bg`, `surface`, `border`, `text`, `muted`, `accent`.

## Нашр

- **Render** (сервер): `render.yaml`. `DATABASE_URL` дастӣ дар панели Render гузошта мешавад. Ҷадвалҳоро сервер ҳангоми оғоз худаш месозад.
- **Vercel** (сайт): папкаи асосӣ `frontend`. Дар `frontend/vercel.json` `RENDER-HOST.invalid`-ро ба суроғаи хидмати Render иваз кунед.
