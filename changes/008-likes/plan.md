---
status: approved
change: "008"
spec: changes/008-likes/spec.md
created: 2026-12-25
---

# 008 — План: like ва тугмаҳои зери пост

## Approach

Ҷадвали `PostLike` аз 001 ҳаст, ва сервер `counts.likes`, `counts.comments` ва `viewer.liked`-ро дар ҳар пост аллакай медиҳад. Пас дар сервер танҳо ду роҳ лозим аст: мондан ва гирифтан. Модули хурди `likes` мисли `saves` сохта мешавад.

Қисми 2 компоненти `PostActions`-ро месозад: як қатор, ки саҳифаи пост ва баъд лента онро истифода мебаранд.

## Decisions

- D1 — Мондан бо `canReactToPost` санҷида мешавад, на бо `canViewPost` (R-024, банди 5; дастури Ормон). Кӣ постро мебинад, вале ҳуқуқи like надорад, `403 FORBIDDEN` мегирад; дигарон `404 NOT_FOUND`. 009 ҳамин хел мекунад.
- D2 — `DELETE` ҳуқуқро намесанҷад ва ҳамеша `204` медиҳад, мисли захира ва like-и коммент.
- D3 — Ду пахши ҳамзамонро калиди `@@id([userId, postId])` ва `skipDuplicates` нигоҳ медоранд. Агар пост маҳз дар ҳамон лаҳза нест шавад, хатои `P2003` ба `404` мегардад.
- D4 — Сайт ҷавоби серверро интизор мешавад, баъд дил ва шумораро иваз мекунад, мисли `SaveButton`. Баъд `["post", id]`, `["feed"]`, `["saved"]` ва `["user"]` аз нав пурсида мешаванд.
- D5 — Панҷ тугма бо навиштаҷот дар 360 px намеғунҷанд. Барои ҳамин дар қатор танҳо нишона ва шумора намоён аст, номи тугма барои хонандаи экран мемонад (`sr-only`). Ин дар `ShareButton` ва `SaveButton` танҳо намудро иваз мекунад.
- D6 — Тугмаи коммент линк ба `/p/<id>#comments` аст. Дар саҳифаи пост он ба комментҳо мефарояд.
- D7 — Migration ва китобхонаи нав лозим нест. `likes.schema.ts` ҳам лозим нест: дархост body надорад.

## Contracts

```ts
// backend/src/modules/likes/likes.service.ts
likePost(db: PrismaClient, myId: string, postId: string): Promise<void>
unlikePost(db: PrismaClient, myId: string, postId: string): Promise<void>

// frontend/src/features/likes/like-button.tsx
LikeButton({ post }: { post: PostView })
// frontend/src/features/post/post-actions.tsx, барои саҳифаи пост ва лента
PostActions({ post }: { post: PostView })
```

```text
PUT    /api/posts/:id/like     204 · 403 FORBIDDEN · 404 NOT_FOUND
DELETE /api/posts/:id/like     204
Ҳарду бе сессия                401 UNAUTHENTICATED
```

## Files

- **Нав:** `backend/src/modules/likes/likes.routes.ts`, `backend/src/modules/likes/likes.service.ts`, `backend/tests/likes.test.ts`, `frontend/src/features/likes/api.ts`, `frontend/src/features/likes/like-button.tsx`, `frontend/src/features/likes/likes.test.tsx`, `frontend/src/features/post/post-actions.tsx`, `frontend/src/locales/{tg,ru,en}/likes.json`.
- **Тағйир:** `backend/src/app.ts` (танҳо пайваст), `frontend/src/features/post/post-page.tsx` (қатор ва ҷойи `#comments`), `frontend/src/features/post/share-button.tsx` ва `frontend/src/features/saves/save-button.tsx` (танҳо намуд), `README.md`.
- **Розигӣ лозим:** Муҳаммадалӣ (`post-page.tsx`, `share-button.tsx`), Ормон (`app.ts`, `save-button.tsx`).

## Tasks

Қисми 1, сервер:

- [x] T1 — Like мондан ва гирифтан · AC: 008-AC1, 008-AC2, 008-AC3, 008-AC4, 008-AC5, 008-AC6, 008-AC7, 008-AC8 · files: backend/src/modules/likes/likes.routes.ts, backend/src/modules/likes/likes.service.ts, backend/src/app.ts, backend/tests/likes.test.ts

Қисми 2, экран, баъди merge-и 009:

- [x] T2 — Тугмаи like · AC: 008-AC10, 008-AC11, 008-AC13 · files: frontend/src/features/likes/api.ts, frontend/src/features/likes/like-button.tsx, frontend/src/features/likes/likes.test.tsx, frontend/src/locales/tg/likes.json, frontend/src/locales/ru/likes.json, frontend/src/locales/en/likes.json
- [x] T3 — Қатори тугмаҳо · AC: 008-AC9, 008-AC12, 008-AC13 · files: frontend/src/features/post/post-actions.tsx, frontend/src/features/post/post-page.tsx, frontend/src/features/post/share-button.tsx, frontend/src/features/saves/save-button.tsx, frontend/src/features/likes/likes.test.tsx
- [x] T4 — Санҷиш дар браузер, далелҳо, README ва матни PR · AC: 008-AC9, 008-AC10, 008-AC13 · files: README.md, changes/008-likes/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 008-AC1 | T1 | тест `[008-AC1] a like is kept and counted, my own post too` |
| 008-AC2 | T1 | тест `[008-AC2] taking a like back leaves the likes of others` |
| 008-AC3 | T1 | тест `[008-AC3] two likes at the same moment make one` |
| 008-AC4 | T1 | тест `[008-AC4] a hidden and a missing post give the same answer` |
| 008-AC5 | T1 | тест `[008-AC5] a post seen only through a save cannot be liked` |
| 008-AC6 | T1 | тест `[008-AC6] my like can be taken back after the post is hidden` |
| 008-AC7 | T1 | тест `[008-AC7] a guest gets 401` |
| 008-AC8 | T1 | тест `[008-AC8] the comments number has the replies` |
| 008-AC9 | T3, T4 | тест `[008-AC9] the row has like, comment, share and save with numbers`; браузер |
| 008-AC10 | T2, T4 | тест `[008-AC10] the heart and the number change, other places are asked again`; браузер |
| 008-AC11 | T2 | тест `[008-AC11] an error keeps the old state, a second press sends nothing` |
| 008-AC12 | T3 | тест `[008-AC12] the comment button leads to the comments` |
| 008-AC13 | T2, T3, T4 | `locales.test.ts`; браузер дар 360 px, равшан ва торик |

Must NOT:

- `backend/prisma` нисбат ба `main` фарқ надорад.
- Рӯйхати like-гузорҳо: ягон роҳи `GET` барои like нест.
- Ҳамаи тестҳои `[005-…]` ва `[010-…]` мегузаранд.

## Risks

- **009 дер merge мешавад.** Он гоҳ қисми 2 интизор мемонад. Қисми 1-ро алоҳида PR мекунем ва ҳамзамон сервери лентаро (007) сар мекунем.
- **Агар 011 ба мавҷи 2 гузарад,** қатор чор тугма мемонад, ва R-038 тағйири ТЗ аз Ормон мехоҳад.

## Log
- 2026-12-25 — сохта шуд. Тасдиқ нашудааст.
- 2026-12-25 — тасдиқи Амрулло («утверждаю»), spec ва план якҷоя, бо пешниҳодҳои `[ASSUMPTION]`.
- 2026-12-25 — T1, T2 ва T3 иҷро шуданд. ↔ Қисми 2 пеш аз merge-и 009 навишта шуд, бо дархости Амрулло. Бо шохаи 009 якҷоя санҷида шуд: дар `app.ts` бархӯрд нест, дар `post-page.tsx` ҳаст. Ҳангоми якҷоякунӣ `<Comments />` дар дохили `<div id="comments">` меистад.
- 2026-12-25 — D4 иваз шуд, шохаи `fix/2026-12-25-like-fast-press`: дил пеш аз ҷавоби сервер иваз мешавад, дархостҳо паси ҳам мераванд, то сервер ба пахши охирин расад.
