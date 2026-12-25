---
status: approved
change: "011"
spec: changes/011-repost/spec.md
created: 2026-12-25
---

# 011 — План: репост

## Approach

Ҷадвали `Repost` аз 001 ҳаст, `toPostViews` майдонҳои `reposted` ва `canRepost`-ро аллакай медиҳад, ва лента (007) репостҳоро мехонад. Мондааст: ду роҳ барои репост ва бекоркунӣ, як рӯйхат барои таб, истиснои R-024 дар `core/access` ва тугма. Шоха аз 007 сар мешавад.

## Decisions

- D1 — Истиснои R-024 дар ду ҷойи `core/access.ts`, ки 010 барояш нишона мондааст: `visiblePosts` ва `canReactToPost` шарти «касе репост кардааст, ки мӯҳтавояшро мебинам»-ро мегиранд. Файлҳои пост, саҳифаи пост, комментҳо, захира ва лента онро худкор мегиранд.
- D2 — Майдони иловагӣ лозим нест: репости нави аккаунти пӯшида манъ аст, пас ҳар репости мавҷуда пеш аз пӯшидан шудааст (architecture.md). Ин R-024, банди 4-ро ҳам иҷро мекунад.
- D3 — Репост ва пӯшидани аккаунт дар як лаҳза рӯй дода метавонанд. Барои ҳамин репост дар transaction сатри муаллифро бо `FOR SHARE` мебандад ва `isPrivate`-ро баъди он мехонад. Бе ин D2 вайрон мешуд.
- D4 — `PUT`: аввал `canViewPost` (`404`), баъд, агар репости ман аллакай бошад, `204` бе тағйир; баъд пости худ ё аккаунти пӯшида `403 CANNOT_REPOST`.
- D5 — `DELETE` ҳуқуқро намесанҷад ва ҳамеша `204` медиҳад, мисли like ва захира.
- D6 — `GET /users/:username/reposts` мисли рӯйхати постҳо: `404`, агар корбар набошад, `403 PRIVATE_ACCOUNT` ба бегонаи аккаунти пӯшида. Тартиб аз рӯи вақти репост.
- D7 — Тугма фаъол аст, агар `reposted || canRepost`. Репости фаъол нишонаи ғафс ва кабуд дорад ва `aria-pressed`, пас на танҳо ранг фарқ мекунад.
- D8 — Таб `PostList`-и 005-ро бо параметри нави `showAuthor` истифода мебарад: номи муаллиф дар поёни сурати хурд. Дар табҳои дигар намуд тағйир намеёбад.
- D9 — Баъди ҷавоб тугма дарҳол иваз мешавад, баъд `["post", id]`, `["feed"]`, `["saved"]` ва `["user"]` аз нав пурсида мешаванд, мисли like.

## Contracts

```ts
// backend/src/modules/reposts/reposts.service.ts
repostPost(db: PrismaClient, myId: string, postId: string): Promise<void>
cancelRepost(db: PrismaClient, myId: string, postId: string): Promise<void>
listReposts(db: PrismaClient, viewerId: string, username: string, page: Page): Promise<{ items: PostView[]; nextCursor: string | null }>

// frontend/src/features/reposts/
RepostButton({ post }: { post: PostView })
RepostedPosts({ username }: { username: string })
```

```text
PUT    /api/posts/:id/repost                       204 · 403 CANNOT_REPOST · 404 NOT_FOUND
DELETE /api/posts/:id/repost                       204
GET    /api/users/:username/reposts?cursor&limit   200 { items: PostView[], nextCursor }   403 PRIVATE_ACCOUNT · 404 NOT_FOUND
Ҳама бе сессия                                     401 UNAUTHENTICATED
```

## Files

- **Нав:** `backend/src/modules/reposts/reposts.routes.ts`, `backend/src/modules/reposts/reposts.service.ts`, `backend/tests/reposts.test.ts`, `frontend/src/features/reposts/api.ts`, `frontend/src/features/reposts/repost-button.tsx`, `frontend/src/features/reposts/reposted-posts.tsx`, `frontend/src/features/reposts/reposts.test.tsx`, `frontend/src/locales/{tg,ru,en}/reposts.json`.
- **Тағйир:** `backend/src/core/access.ts`, `backend/src/app.ts` (пайваст), `frontend/src/features/post/post-actions.tsx`, `frontend/src/features/post/post-grid.tsx` (`showAuthor`), `frontend/src/features/profile/profile-page.tsx` (танҳо таб), `frontend/src/test/fake-server.ts`, `README.md`.
- **Розигӣ лозим:** Ормон (`access.ts`, `app.ts`, `profile-page.tsx`, `fake-server.ts`), Муҳаммадалӣ (`post-grid.tsx`).

## Tasks

- [x] T1 — Истиснои репост дар `core/access` · AC: 011-AC8, 011-AC9, 011-AC10 · files: backend/src/core/access.ts, backend/tests/reposts.test.ts
- [x] T2 — Репост, бекоркунӣ ва рӯйхат дар сервер · AC: 011-AC1, 011-AC2, 011-AC3, 011-AC4, 011-AC5, 011-AC6, 011-AC7, 011-AC11, 011-AC12 · files: backend/src/modules/reposts/reposts.routes.ts, backend/src/modules/reposts/reposts.service.ts, backend/src/app.ts, backend/tests/reposts.test.ts
- [x] T3 — Тугмаи репост · AC: 011-AC13, 011-AC14, 011-AC15, 011-AC16 · files: frontend/src/features/reposts/api.ts, frontend/src/features/reposts/repost-button.tsx, frontend/src/features/reposts/reposts.test.tsx, frontend/src/features/post/post-actions.tsx, frontend/src/locales/tg/reposts.json, frontend/src/locales/ru/reposts.json, frontend/src/locales/en/reposts.json
- [x] T4 — Таби «Репостҳо» · AC: 011-AC11, 011-AC13, 011-AC16 · files: frontend/src/features/reposts/reposted-posts.tsx, frontend/src/features/reposts/reposts.test.tsx, frontend/src/features/post/post-grid.tsx, frontend/src/features/profile/profile-page.tsx, frontend/src/test/fake-server.ts
- [x] T5 — Браузер, далелҳо, README, матни PR · AC: 011-AC8, 011-AC13, 011-AC14, 011-AC16 · files: README.md, changes/011-repost/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 011-AC1 | T2 | тест `[011-AC1] a repost is kept` |
| 011-AC2 | T2 | тест `[011-AC2] cancelling leaves the post and the reposts of others` |
| 011-AC3 | T2 | тест `[011-AC3] two reposts at the same moment make one with the first date` |
| 011-AC4 | T2 | тест `[011-AC4] my own post and a private account cannot be reposted` |
| 011-AC5 | T2 | тест `[011-AC5] a hidden and a missing post give the same answer` |
| 011-AC6 | T2 | тест `[011-AC6] an old repost can be cancelled after closing, not made again` |
| 011-AC7 | T2 | тест `[011-AC7] a guest gets 401 everywhere` |
| 011-AC8 | T1, T5 | тест `[011-AC8] who sees the reposter sees the post, its files and page`; браузер |
| 011-AC9 | T1 | тест `[011-AC9] such a post can be liked` |
| 011-AC10 | T1 | тест `[011-AC10] without a visible repost the post is hidden` |
| 011-AC11 | T2, T4 | тест `[011-AC11] newest reposts first, ten at a time` дар сервер; номи муаллиф дар сайт |
| 011-AC12 | T2 | тест `[011-AC12] a stranger gets no reposts of a private account` |
| 011-AC13 | T3, T4, T5 | тест `[011-AC13] the feed and the tab are asked again`; браузер |
| 011-AC14 | T3, T5 | тест `[011-AC14] the button is off for my post and a private one, an old repost can be cancelled`; браузер |
| 011-AC15 | T3 | тест `[011-AC15] an error keeps the old state, a second press sends nothing` |
| 011-AC16 | T3, T4, T5 | `locales.test.ts`; браузер дар 360 px, равшан ва торик |

Must NOT:

- `backend/prisma` нисбат ба `main` фарқ надорад.
- Ҳамаи тестҳои `[006-…]`, `[007-…]`, `[008-…]` ва `[010-…]` бе тағйир мегузаранд.

## Risks

- **Ҳуқуқ васеъ мешавад.** Хато дар `core/access` пости пӯшидаро ба бегона мекушояд. Барои ҳамин T1 аввал меояд ва тестҳояш ҳолатҳои манфиро ҳам месанҷанд.
- **Вақт.** Агар 011 то имтиҳон нарасад, ТЗ иҷозат медиҳад, ки репост ба мавҷи 2 гузарад; қарорро Ормон мебарорад. Лента ва like бе он низ кор мекунанд.

## Log
- 2026-12-25 — сохта шуд. Тасдиқ нашудааст.
- 2026-12-25 — тасдиқи Амрулло («утверждаю»), spec ва план якҷоя, бо ҷойи номи муаллиф дар таб.
- 2026-12-25 — T1–T5 иҷро шуданд. Бо шохаи 009 якҷоя санҷида шуд: бархӯрд танҳо дар `post-page.tsx`, ҳамон бархӯрди 007.
- 2026-12-25 — CR-018, шохаи `work/2026-12-25-011-repost-look`. ↔ D7: репости фаъол дигар кабуд ва ғафс нест, дар дохилаш ✓ меистад; нишонаи умумӣ `RepostIcon` барои лента ва Reels. ↔ D9: нишона ва шумора пеш аз ҷавоби сервер иваз мешаванд, мисли like.
- 2026-12-25 — рақами CR-017 ба CR-018 иваз шуд, чунки CR-017 дар `main` ба ҳалқаи stories дода шудааст.
