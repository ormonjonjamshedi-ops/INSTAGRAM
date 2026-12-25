---
status: approved
change: "007"
spec: changes/007-feed/spec.md
created: 2026-12-25
---

# 007 — План: лента

## Approach

Шоха аз 008 сар мешавад, чунки лента `PostActions`-ро истифода мебарад. Дар сервер модули нави `feed` ду рӯйхатро паси ҳам медиҳад: `following`, баъд `suggested`. Намуди постро `toPostViews` месозад. Дар сайт саҳифаи асосӣ рӯйхатро бо `PostCard` нишон медиҳад ва ҳангоми варақзанӣ худаш қисми навбатиро мегирад.

## Decisions

- D1 — «Доираи ман» = худам ва обунаҳои `ACCEPTED`. Қисми `following` аз ду манбаъ ҷамъ мешавад: постҳои доира ва репостҳои доира. Агар муаллифи пост худаш дар доира бошад, репосташ гирифта намешавад: худи пост мемонад.
- D2 — Барои репостҳо база ҳар постро як бор бо вақти репости охиринаш медиҳад (`groupBy postId`, `_max createdAt`). Пас такрор дар байни қисмҳо ҳам намешавад.
- D3 — Ҳамаи рӯйхатҳо бо `visiblePosts(me)` филтр мешаванд. 011 истиснои репостро дар `core/access` илова мекунад, ва лента онро бе тағйир мегирад.
- D4 — `suggested`: муаллиф аккаунти кушода дорад, ман нестам ва дар обунаҳои `ACCEPTED` нест, ва пост дар `following` чун репост нест. Аккаунти дархосташ интизор, ки кушода шудааст, тавсия мемонад.
- D5 — Ҷой дар рӯйхат: вақт ва `postId`. `cursor` чунин аст: `following.<cursor>` ё `suggested.<cursor>`, бо `makeCursor`-и мавҷуда. Барои хондани қисми дохилӣ `readPage` истифода мешавад, `core/page.ts` тағйир намеёбад.
- D6 — Сервер `limit + 1` сатр мегирад. Агар `following` кам бошад, боқимонда аз `suggested` пур мешавад, пас саҳифа ҳамеша пур аст.
- D7 — Кортаи пост (муаллиф, вақт, файлҳо, тугмаҳо, матн) аз `post-page.tsx` ба `post-card.tsx` мегузарад. Саҳифаи пост ва лента як кортаро истифода мебаранд.
- D8 — Боркунии худкор бо `IntersectionObserver`-и браузер, бе китобхонаи нав. Агар хато шавад, тугмаи «Аз нав» мебарояд ва боркунии худкор меистад.
- D9 — Баъди like дил дар лента дарҳол иваз мешавад: `useLike` постро дар `["feed"]` ҳам нав мекунад. Follow ва бекоркунии он `["feed"]`-ро аз нав мепурсад.
- D10 — Migration лозим нест: индексҳои `Post` ва `Repost` аз 001 ҳастанд.

## Contracts

```ts
// backend/src/modules/feed/feed.service.ts
type FeedItem = { key: string; section: 'following' | 'suggested'; repostedBy: UserCard | null; post: PostView };
listFeed(db: PrismaClient, myId: string, page: FeedPage): Promise<{ items: FeedItem[]; nextCursor: string | null }>

// frontend
PostCard({ post, children }: { post: PostView; children?: ReactNode })   // features/post/post-card.tsx
Feed()                                                                   // features/feed/feed.tsx
```

```text
GET /api/feed?cursor&limit    200 { items: FeedItem[], nextCursor }   400 VALIDATION_ERROR · 401 UNAUTHENTICATED
```

## Files

- **Нав:** `backend/src/modules/feed/feed.routes.ts`, `backend/src/modules/feed/feed.schema.ts`, `backend/src/modules/feed/feed.service.ts`, `backend/tests/feed.test.ts`, `frontend/src/features/feed/api.ts`, `frontend/src/features/feed/feed.tsx`, `frontend/src/features/feed/feed.test.tsx`, `frontend/src/features/post/post-card.tsx`, `frontend/src/locales/{tg,ru,en}/feed.json`.
- **Тағйир:** `backend/src/app.ts` (пайваст), `frontend/src/shell/home-page.tsx`, `frontend/src/shell/pages.test.tsx` (агар лозим шавад), `frontend/src/features/post/post-page.tsx`, `frontend/src/features/likes/api.ts`, `frontend/src/features/follow/api.ts`, `frontend/src/test/fake-server.ts`, `README.md`.
- **Розигӣ лозим:** Ормон (`app.ts`, `home-page.tsx`, `pages.test.tsx`, `fake-server.ts`), Муҳаммадалӣ (`post-page.tsx`).

## Tasks

- [x] T1 — Сервери лента: ду қисм, репостҳо, ҳуқуқ, cursor · AC: 007-AC1, 007-AC2, 007-AC3, 007-AC4, 007-AC5, 007-AC6, 007-AC7 · files: backend/src/modules/feed/feed.routes.ts, backend/src/modules/feed/feed.schema.ts, backend/src/modules/feed/feed.service.ts, backend/src/app.ts, backend/tests/feed.test.ts
- [x] T2 — Кортаи умумии пост · AC: 007-AC9 · files: frontend/src/features/post/post-card.tsx, frontend/src/features/post/post-page.tsx
- [x] T3 — Экрани лента · AC: 007-AC9, 007-AC10, 007-AC11, 007-AC12, 007-AC13, 007-AC14 · files: frontend/src/features/feed/api.ts, frontend/src/features/feed/feed.tsx, frontend/src/features/feed/feed.test.tsx, frontend/src/features/likes/api.ts, frontend/src/features/follow/api.ts, frontend/src/shell/home-page.tsx, frontend/src/shell/pages.test.tsx, frontend/src/test/fake-server.ts, frontend/src/locales/tg/feed.json, frontend/src/locales/ru/feed.json, frontend/src/locales/en/feed.json
- [x] T4 — Суръат бо 10 корбар, браузер, далелҳо, README, матни PR · AC: 007-AC6, 007-AC8, 007-AC10, 007-AC14 · files: README.md, changes/007-feed/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 007-AC1 | T1 | тест `[007-AC1] my posts and accepted follows, newest first` |
| 007-AC2 | T1 | тест `[007-AC2] a repost stands at its own time with both names` |
| 007-AC3 | T1 | тест `[007-AC3] one post once: the post wins, then the newest repost` |
| 007-AC4 | T1 | тест `[007-AC4] open accounts come after my circle, or at once without follows` |
| 007-AC5 | T1 | тест `[007-AC5] hidden posts never come` |
| 007-AC6 | T1, T4 | тест `[007-AC6] 25 posts are 10, 10 and 5`, бо вақти якхела ва пости нав дар байн; браузер |
| 007-AC7 | T1 | тест `[007-AC7] a guest gets 401` |
| 007-AC8 | T4 | скрипти суръат: 10 дархости ҳамзамон ба сервер |
| 007-AC9 | T2, T3 | тест `[007-AC9] a card has the author, the files, the text and the buttons` |
| 007-AC10 | T3, T4 | тест `[007-AC10] the end of the list asks for the next part`; браузер |
| 007-AC11 | T3 | тест `[007-AC11] the heading stands once before the suggested posts` |
| 007-AC12 | T3 | тест `[007-AC12] empty, loading, error with a retry` |
| 007-AC13 | T3 | тест `[007-AC13] a like changes the card, a follow asks the feed again` |
| 007-AC14 | T3, T4 | `locales.test.ts`; браузер дар 360 px, равшан ва торик |

Must NOT:

- `backend/prisma` нисбат ба `main` фарқ надорад.
- Маълумоти шахсӣ: `[007-AC2]` месанҷад, ки дар `repostedBy` ва `author` танҳо майдонҳои `UserCard` ҳастанд.
- Ҳамаи тестҳои `[005-…]`, `[008-…]` ва `[010-…]` мегузаранд.

## Risks

- **009 ва 008 ҳанӯз дар `main` нестанд.** Код ва тестҳо интизор намешаванд, вале PR-и 007 баъди 008 merge мешавад. Бархӯрди `post-page.tsx` як бор, дар охир, ҳал мешавад.
- **Суръат дар Render-и ройгон** аз компютер фарқ мекунад. AC8-ро баъди нашр дар сайти воқеӣ низ санҷидан лозим.

## Log
- 2026-12-25 — сохта шуд. Тасдиқ нашудааст.
- 2026-12-25 — тасдиқи Амрулло («утверждаю»), spec ва план якҷоя, бо сарлавҳаи тавсияҳо (AC11).
- 2026-12-25 — T1–T4 иҷро шуданд. ↔ Тестҳои `[001-AC6]` ва `[024-AC4]` иваз шуданд: матни «Ҳоло пост нест» акнун баъди ҷавоби сервер мебарояд. ↔ D7: `PostCard` ба ғайр аз `children` (болои муаллиф) `footer` (зери матн) низ мегирад.
- 2026-12-25 — бо шохаи 009 якҷоя санҷида шуд: бархӯрд танҳо дар `post-page.tsx`. Ҳангоми якҷоякунӣ `<OwnerActions />` ва `<Comments />` ба `footer` мераванд.
