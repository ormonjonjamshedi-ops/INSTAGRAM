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
   | `PORT` | не | пешфарз `3000`. Танҳо дар ҳамин файл: сайт онро аз ин ҷо мехонад |
   | `APP_ORIGIN` | не | суроғаи сайт, пешфарз `http://localhost:5173`; дар Render суроғаи сайти Vercel |
   | `DEMO_PASSWORD` | не | пароли корбарони намоишӣ, аз 8 аломат |
   | `BREVO_API_KEY`, `MAIL_FROM` | не, танҳо ҳарду якҷоя | калиди Brevo ва email-и фиристанда. Бе онҳо бақайдгирӣ рамзи email намепурсад ва линки «Паролро фаромӯш кардед?» намебарояд |
   | `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | не, танҳо ҳар се якҷоя | калидҳои LiveKit Cloud (суроға бо `wss://`). Бе онҳо тугмаҳои занг ва «Пахши зинда» намебароянд, дигар ҳама чиз кор мекунад. Соати компютер бояд дуруст бошад, вагарна LiveKit 401 медиҳад |

4. `npm run dev` — базаро омода мекунад, сервер (3000) ва сайт (<http://localhost:5173>) якҷоя сар мешаванд.

## Додаҳои намоишӣ

`npm run demo` базаро бо 12 корбари намоишӣ, 46 пост (10-тоаш reel бо видео), like, коммент ва обунаҳо пур мекунад. Пеш аз он `DEMO_PASSWORD`-ро ба `backend/.env` нависед. Агар ин танзим бошад, сервер ҳангоми оғоз худаш ҳамин корро мекунад.

- Такрор чизеро дучанд намекунад, корбарони воқеӣ бетағйир мемонанд.
- Даромадан: `<username>@lahza.example` ва `DEMO_PASSWORD`, масалан `zarina.safar@lahza.example`. Аккаунти пӯшида бо ду дархости интизор: `parvina.subh`.
- Матнҳо: `backend/src/demo/demo-content.ts`. Суратҳо ва муаллифонашон: `backend/demo/`.

## Санҷиш

`npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`.

## Код аз куҷо хонда мешавад

Бо ҳамин тартиб хонед. Дар аввали ҳар файл навишта шудааст, ки он чӣ кор мекунад.

**Сервер** (`backend/src/`), роҳи як дархост:

1. `server.ts` — барнома аз ҳамин ҷо сар мешавад.
2. `app.ts` — кадом суроғаро кадом код ҷавоб медиҳад.
3. `modules/health/health.routes.ts` — мисоли як суроға: `/api/health`.
4. `core/` — қисмҳои умумӣ: танзимҳо, база, хатоҳо.

**Сайт** (`frontend/src/`), роҳи як саҳифа:

1. `app/layout.tsx` — сайт (Next.js) аз ҳамин ҷо сар мешавад.
2. `app/` — ҳар папка як суроға аст: `app/(site)/reels/page.tsx` суроғаи `/reels`-ро мекушояд. `(site)` дар суроға нест, он танҳо саҳифаҳои дорои менюро ҷамъ мекунад.
3. `shell/providers.tsx` — забон, намуд ва маълумоти сервер барои ҳамаи саҳифаҳо.
4. `shell/site-frame.tsx` — чорчӯба: меню, саҳифа, тавсияҳо.
5. `shell/side-menu.tsx` ва `shell/menu.ts` — меню ва рӯйхати бандҳои он.
6. `shell/home-page.tsx` — мисоли як саҳифаи сода.
7. `styles/theme.css` — ҳамаи рангҳо.

## Илова кардани функсия

- **Сервер:** папкаи `backend/src/modules/<ном>/` бо `<ном>.routes.ts`, `.schema.ts`, `.service.ts`; пайваст дар `backend/src/app.ts` пеш аз `notFound`. Хато: `throw new AppError(status, "CODE")`. База: `prisma()` аз `core/prisma.ts`.
- **Танҳо барои корбари даромада:** дар сервер `requireUser(db)` аз `core/auth.ts` пеш аз роҳ, корбар дар `res.locals.user`. Дар сайт ҳамаи саҳифаҳои дохили `app/(site)/` аллакай пӯшидаанд, корбарро `useMe()` медиҳад.
- **Дархост ба сервер:** `api()` аз `frontend/src/shared/api/client.ts` бо TanStack Query.
- **Матн:** `frontend/src/locales/{tg,ru,en}/<ном>.json`. Файл худкор бор мешавад. Матн дар компонент хатои lint аст.
- **Саҳифа:** саҳифаи холии функсияи шумо аллакай ҳаст: `frontend/src/features/<ном>/<ном>-page.tsx`. Танҳо онро пур кунед. Файли саҳифа бо `'use client'` сар мешавад. Барои суроғаи нав `frontend/src/app/(site)/<суроға>/page.tsx` созед, мисол дар `app/layout.tsx`. Линк: `next/link`.
- **Форма:** `Form` ва `Field` аз `frontend/src/shared/ui/form.tsx`, номи майдонҳо ва хатоҳо дар `locales/*/form.json`. Дар сервер `check(қоидаҳо, req.body)` аз `core/check.ts`.
- **Профил:** саҳифаи ҳар кас `/u/<username>`, линк: `profilePath(username)`. Сурати корбар: `<Avatar url={...} />`. Кӣ постҳоро мебинад: `canViewContent()` аз `backend/src/core/access.ts`.
- **Ҳуқуқи пост:** дидан `canViewPost()`, like ва коммент `canReactToPost()`, рӯйхатҳо `visiblePosts()`, ҳама аз `backend/src/core/access.ts`. Барои like ва коммент `canViewPost()`-ро нагиред: касе, ки постро танҳо аз рӯи захира мебинад, like ва коммент монда наметавонад.
- **Story:** сервер `backend/src/modules/stories/`, сайт `features/stories/`: қатор `<StoryRow />`, тамошогар `<StoryViewer groups start onClose />`, доира дар профил `<ProfilePhoto />`, архив `/stories/archive`. Ҳуқуқ: `canViewStory()` ва `visibleStories()` аз `core/access.ts`, 24 соат ҳам дар ҳамон ҷост. Story бо файлаш якҷоя нест мешавад: сатри `Media`-ро нест кунед.
- **Reels:** сервер `backend/src/modules/reels/`, `GET /api/reels?tab=all|friends`, `GET /api/reels/:id`; сайт `features/reels/`. Reel посте аст, ки танҳо як видео дорад, ҷадвали алоҳида надорад. Линк: `reelPath(id)`. Кӣ like монд: `GET /api/posts/:id/likes`.
- **Реклама:** сервер `backend/src/modules/ads/`, `PUT, DELETE /api/ads/:postId`, `GET /api/ads?place=feed|reels`; сайт `features/ads/`. Реклама сатри `Ad` дар назди пости оддӣ аст (1, 3 ё 7 рӯз), худи пост тағйир намеёбад. Ҳамаи шартҳои «кӣ мебинад» дар `listAds()`, ҷойҳо (баъди 3, 8, 13 …) дар `adAfter()`. `post.ad` танҳо ба соҳиб меояд.
- **Сохтан:** меню `frontend/src/shell/create-menu.tsx`; саҳифаҳо `/create` (пост), `/create/reel` (танҳо як видео), `/create/ad` (рекламаи пости худ). Форма ягона аст: `features/post/post-form.tsx`, онро таҳрири пост ҳам истифода мебарад.
- **Коммент:** сервер `backend/src/modules/comments/`, сайт `features/comments/`. Дар саҳифаи пост `<Comments post={post} />`, дар лента `<CommentsWindow post onClose />`: онро тугмаи коммент дар `PostActions` мекушояд. Дар Reels лавҳаи торики `<ReelComments post frame onClose />` (CR-020): рӯйхат ҳамон аст, намуди дигарро коммент аз `ReelLookContext` мегирад, матни навро ҳар ду форма бо `useCommentDraft()` мефиристанд. Like ба коммент ҳам дар ҳамин ҷост: `PUT, DELETE /api/comments/:id/like`. Шумораи комментҳо бо ҷавобҳо: `post.counts.comments`.
- **Рӯйхат ва захира:** дар сервер `readPage()` ва `makeCursor()` аз `core/page.ts`, дар сайт `PostList` аз `features/post/post-grid.tsx`. Тугмаи захира: `<SaveButton postId isSaved />` аз `features/saves`.
- **Ҷустуҷӯ:** модули `backend/src/modules/search`, саҳифаҳо дар `features/search`. Дар натиҷаҳои ҷустуҷӯ постро бо `openTo()` филтр кунед, на бо `visiblePosts()`: захира ва репост он ҷо истисно намедиҳанд.
- **Тугмаҳои зери пост:** `<PostActions post={post} />` аз `features/post/post-actions.tsx`: like, коммент, репост, мубодила ва захира дар як қатор, барои саҳифаи пост ва лента. Like дар сервер: `backend/src/modules/likes/`, `PUT, DELETE /api/posts/:id/like`. Ду пахш ба сурат ё видео (`<Carousel onLike />`) танҳо like мемонад ва онро ҳеҷ гоҳ намегирад.
- **Лента:** сервер `backend/src/modules/feed/`, `GET /api/feed`; сайт `<Feed />` аз `features/feed/feed.tsx`. Кортаи пост: `<PostCard post={post} />` аз `features/post/post-card.tsx`, барои лента ва саҳифаи пост. Амале, ки таркиби лентаро иваз мекунад, `["feed"]`-ро аз нав мепурсад.
- **Репост:** сервер `backend/src/modules/reposts/`, `PUT, DELETE /api/posts/:id/repost`, `GET /api/users/:username/reposts`; сайт `features/reposts/`. Пости репостшудаи аккаунти баъд пӯшидашударо ҳар кас мебинад, ки мӯҳтавои репосткунандаро мебинад: ин дар `core/access.ts` аст.
- **Сурат:** пеш аз фиристодан `makeSmall(file)` аз `frontend/src/features/media/make-small.ts`, баъд `POST /api/media`.
- **Паёмҳо:** сервер `backend/src/modules/conversations/` (сӯҳбатҳо, дархостҳо, паёмҳо), сайт `features/messages/`. Тугма дар профил: `<MessageButton />`, мубодилаи пост: `<ShareButton />` аз `features/post/share-button.tsx`. Кӣ ба кӣ навишта метавонад: `members.ts` дар ҳамон папкаи сервер; кӣ файли паёмро мебинад: `canViewMessage()` аз `backend/src/core/access.ts`.
- **Сӯҳбати гурӯҳӣ:** сервер `groups.service.ts` дар ҳамон папка (сохтан, илова, хориҷ, ном ва сурат), сайт `new-group.tsx`, `group-window.tsx`, `event-line.tsx`. Админ сутуни алоҳида надорад: он аъзоест, ки `seat`-и хурдтарин дорад. Блок дар гурӯҳ танҳо паёмҳоро пинҳон мекунад: `unblockedMessages()` аз `core/access.ts`.
- **Зангҳо:** сервер `backend/src/modules/calls/` (`call-rooms.ts` ягона ҷойест, ки бо LiveKit гап мезанад), сайт `features/calls/` (`room.ts` низ ҳамин тавр). `<CallCenter>` дар layout аз болои ҳамаи саҳифаҳо меистад. Чаро ин хел: `docs/adr/0007-calls.md`.
- **Мағоза:** сервер `modules/products/`, сайт `features/shop/`. Мол постест, ки сатри `Product` дорад ([ADR-0008](docs/adr/0008-product-is-a-post.md)). Ҳар рӯйхати нави постҳо бояд `onlyPosts`-ро аз `core/access.ts` гирад, вагарна мол дар он мебарояд. Нарх дар база ва дар код садяки асъор аст: 12,50 = 1250.
- **Огоҳиномаҳо:** сервер `backend/src/modules/notifications/`, сайт `features/notifications/`. Ҷадвали алоҳида нест: рӯйхат аз like, коммент ва follow сохта мешавад, `User.notificationsSeenAt` мегӯяд, ки то кадом лаҳза дида шудааст. Рақами меню: `GET /api/me/notifications/count`, дархостҳои интизор ҳам дар он ҳастанд. Баъди амале, ки рақамро иваз мекунад, `["notifications"]`-ро аз нав пурсед.
- **Чизҳои нави паёмҳо (033):** ҳама дар ҳамон ду папка. «Менависад…»: `typing.ts`, `typing-line.tsx`; сигнал танҳо id дорад ва дар база навишта намешавад. Хомӯш ва нест кардани сӯҳбат: `chat-menu.tsx`; сӯҳбати нестшуда `clearedUpTo` дорад, паёмҳои то он рақам танҳо барои ҳамон кас пинҳонанд (`hiddenFor()` аз `core/access.ts`). Фиристодан ба дигарӣ: `forward-dialog.tsx`, дар сервер `copyMessage()`; файл нусха мешавад. «1 бор»: `once.service.ts` ва `once-look.tsx`; суроғаи чунин файл ба ҳеҷ кас дода намешавад, танҳо байтҳо бо `POST /api/messages/:id/open`, ва баъди дидани ҳама файл аз база меравад. Акси экранро манъ кардан мумкин нест.
- **Пайвасти зинда:** `backend/src/modules/live/`, сайт `features/messages/live.ts`. Сервер танҳо сигнали «чизе дигар шуд» ё «ин кас менависад» мефиристад, бе матни паём; сайт маълумотро бо дархости оддӣ аз нав мепурсад. Чаро: [ADR-0005](docs/adr/0005-live-connection.md). Сайт ба он аз `SERVER_ADDRESS` (`frontend/server-address.ts`) мепайвандад, сервер танҳо `APP_ORIGIN`-ро қабул мекунад.
- **Блок:** сервер `backend/src/modules/blocks/`, сайт `features/blocks/`. Рӯйхати наве, ки одамон ё чизҳои онҳоро нишон медиҳад, бояд `notBlocked(viewerId)` аз `backend/src/core/access.ts` дошта бошад; `openTo()` ва `visiblePosts()` онро аллакай доранд. Дар SQL: `blockedWith()`. Ба одами блокшуда ҳамеша 404 диҳед, на 403.
- **Шикоят ва админ:** сервер `backend/src/modules/reports/` ва `modules/admin/`, сайт `features/reports/` ва `features/admin/`: `/admin/reports`, `/admin/banned`. Тугма: `<ReportButton />`. Роҳи админро бо `requireAdmin` баъди `requireUser` муҳофизат кунед.
- **Админ таъин кардан:** танҳо дар база, аз сайт мумкин нест: `UPDATE "User" SET "role" = 'ADMIN' WHERE "username" = '<username>';`. Баъд саҳифаро навсозӣ кунед, дар «Бештар» банди «Шикоятҳо» пайдо мешавад.
- **Файлҳои пост:** `useUploadList()` аз `frontend/src/features/media/use-upload-list.ts`: сурат ва видеоро хурд мекунад ва мефиристад. Файлҳои тайёр `state === "ready"` доранд, `item.media.id`-ро ба пост диҳед. Файли бе пост баъди 24 соат нест мешавад.
- **Маълумоти пост:** дар сервер `toPostViews(db, viewerId, postIds)` аз `backend/src/modules/posts/posts.service.ts`: постҳоро бо ҳамон тартиб ва як намуд медиҳад. Он ҳуқуқро **намесанҷад**, пеш аз он `canViewPost` ё `canViewContent`-ро даъват кунед. Дар сайт намуди `PostView`, `postPath(id)` ва `usePost(id)` дар `frontend/src/features/post/api.ts`, файлҳои пост: `<Carousel files={post.media} />`, расмҳои хурд: `post-grid.tsx`. «Пости нав» ва таҳрир як формаро истифода мебаранд: `post-form.tsx`, файлҳо ва тартибашон: `use-post-files.ts`.
- **Тугмаи тайёр:** `disabled`-ро аз тугма ё майдон гиред, вақте функсияаш кор мекунад.
- **Равзана:** `<FullDialog label onClose />` аз `frontend/src/shared/ui/full-dialog.tsx`, андоза бо `className`.
- **Саҳифаи холӣ:** `EmptyState` аз `frontend/src/shared/ui/empty-state.tsx`.
- **Ранг:** танҳо `bg`, `surface`, `border`, `text`, `muted`, `accent`, `on-accent` (матн дар рӯи кабуд). `like` (сурх) танҳо барои дили like аст: `<HeartButton />` аз `features/likes/heart-button.tsx`, барои пост ва коммент.

## Рамзи email ҳангоми бақайдгирӣ

1. Дар [brevo.com](https://www.brevo.com) аккаунти ройгон созед (300 мактуб дар як рӯз) ва дар «Senders» email-и фиристандаро тасдиқ кунед.
2. Дар «SMTP & API» → «API Keys» калид созед. Онро ба чат ва git нагузоред.
3. Дар Render → Environment ду танзимро гузоред: `BREVO_API_KEY` ва `MAIL_FROM` (ҳамон email-и тасдиқшуда), баъд «Manual Deploy». Агар танҳо яке бошад, сервер сар намешавад ва номи дигарашро менависад.
4. Агар мактубҳо нарасанд, ҳардуро гиред ва сайтро аз нав кушоед: бақайдгирӣ боз бе рамз мешавад.

**Пароли фаромӯшшуда** ҳамон ду танзим ва ҳамон рамзи 6-рақамаро истифода мебарад: email → рамз → пароли нав, саҳифаи `/forgot-password`. Код: `backend/src/modules/auth/reset.*.ts`, қадамҳо `features/auth/code-steps.tsx`.

## Нашр

- **Render** (сервер): `render.yaml`. `DATABASE_URL` дастӣ дар панели Render гузошта мешавад. Ҷадвалҳоро сервер ҳангоми оғоз худаш месозад. Барои додаҳои намоишӣ `DEMO_PASSWORD`-ро ҳам дар ҳамон ҷо гузоред. Хидмат бо линки ҷамъиятии репозиторий сохта шудааст, барои ҳамин баъди push дар Render «Manual Deploy» лозим аст.
- **Vercel** (сайт): папкаи асосӣ `frontend`, Framework: Next.js. Суроғаи сервер дар `frontend/server-address.ts` аст: `https://lahza-api-ntaj.onrender.com`. Агар хидмати Render иваз шавад, онро дар ҳамон ҷо иваз кунед ё дар Vercel танзими `API_URL`-ро гузоред.
