---
status: approved
change: "014"
spec: changes/014-search/spec.md
created: 2026-12-25
---

# 014 — План: ҷустуҷӯ ва Explore

## Approach

Модули нави серверии `search` чор рӯйхат медиҳад: одамон, hashtag-ҳо, постҳои як hashtag ва Explore. Ҷадвалҳои `User`, `Hashtag`, `PostHashtag`, `PostLike` ва `Comment` аз 001 ҳастанд, пас migration ва китобхонаи нав лозим нест. Намуди постро `toPostViews` месозад.

Дар сайт саҳифаи холии `/search` кор мекунад: бе матн Explore, бо матн hashtag-ҳо ва одамон. Рӯйхатҳоро `PeopleList` ва `PostList`-и мавҷуда нишон медиҳанд. Саҳифаи нав танҳо `/tags/[name]` аст.

## Decisions

- D1 — Одамонро SQL-и худамон меҷӯяд, на `contains`-и Prisma. Ду сабаб, ҳарду дар базаи мо санҷида шуданд: collation-и база `C` аст ва `ILIKE` «Ҷ» ва «ҷ»-ро баробар намешуморад; `contains` аломати `_`-ро «ҳар аломат» мефаҳмад, вале `_` дар username мумкин аст. Мо `strpos(lower(… COLLATE "und-x-icu"), матн) > 0` менависем: он ҳарфҳои кириллиро дуруст хурд мекунад ва аломати махсус надорад (AC1, AC5). Матн ба SQL танҳо чун параметр меравад.
- D2 — Тартиб: `гурӯҳ` (0 — username бо матн сар мешавад, 1 — дигарон), баъд username. `cursor` ҳамин ду чизро нигоҳ медорад. Username ягона аст, пас такрор ва гумшавӣ нест (AC2). SQL танҳо `id`-ҳоро медиҳад, корту ҳолати follow-ро Prisma ва `followStateOf` месозанд.
- D3 — `openTo` аз `core/access.ts` export мешавад. Постҳои hashtag бо шарти `author: openTo(me)` филтр мешаванд, на бо `visiblePosts`: захира ва репост дар ҷустуҷӯ истисно намедиҳанд (AC8). Шумораи hashtag бо ҳамон шарт ҳисоб мешавад.
- D4 — Матни hashtag ҳамон хел омода мешавад, ки `findHashtags` мекунад (NFC ва ҳарфи хурд). Ин функсияи хурд ба `posts/hashtags.ts` илова мешавад, то ду қоида аз ҳам фарқ накунанд. `_` дар `startsWith` бо `\` пешгирӣ мешавад.
- D5 — Explore як SQL аст: постҳои аккаунтҳои кушода аз рӯи `like + коммент`, баъд сана, баъд `id`, то 30-то. Қисми дуюм нест (`nextCursor: null`), чунки тартиб бо ҳар like иваз мешавад ва пост такрор ё гум мешуд.
- D6 — Матни ҷустуҷӯ дар суроғаи саҳифа меистад: `/search?q=…`, бо `router.replace` баъди 300 мс. Пас «Қафо» ва навсозӣ худашон кор мекунанд (AC12). Ҷавоби кӯҳна намебарояд, чунки ҳар матн дар TanStack Query калиди худро дорад (AC11).
- D7 — Рӯйхати одамон дар ҳамон калиди `["people", …]` меистад, то тугмаи follow онро мисли дигар рӯйхатҳо нав кунад. Барои ин `useList`-и `follow/api.ts` суроғаи `?q=`-дорро қабул мекунад, ин як сатр аст.
- D8 — Тугмаи follow дар назди ҳар одам ҳаст, ғайр аз худи ман, мисли рӯйхати обуначиён.

## Contracts

```ts
// backend/src/core/access.ts
export const openTo: (viewerId: string) => Prisma.UserWhereInput       // то ҳол дохилӣ буд

// backend/src/modules/search/search.service.ts
findPeople(db, myId, text: string, page: PeoplePage): Promise<{ items: Person[]; nextCursor: string | null }>
findTags(db, myId, text: string): Promise<{ items: { name: string; posts: number }[] }>
listTagPosts(db, myId, name: string, page: Page): Promise<{ items: PostView[]; nextCursor: string | null }>
listExplore(db, myId): Promise<{ items: PostView[]; nextCursor: null }>
```

```text
GET /api/search/people?q&cursor&limit   200 { items: Person[], nextCursor }    400 VALIDATION_ERROR
GET /api/search/tags?q                  200 { items: { name, posts }[] }       400 VALIDATION_ERROR
GET /api/search/tags/:name/posts        200 { items: PostView[], nextCursor }  400 VALIDATION_ERROR
GET /api/search/explore                 200 { items: PostView[], nextCursor: null }
Ҳама бе сессия                          401 UNAUTHENTICATED
```

Барои hashtag-и нестбуда ва hashtag-е, ки ҳамаи постҳояш пинҳонанд, ҷавоб якхела аст: рӯйхати холӣ.

## Files

- **Нав:** `backend/src/modules/search/{search.routes,search.schema,search.service}.ts`, `backend/tests/search.test.ts`, `frontend/src/features/search/{api.ts,search-results.tsx,tag-page.tsx,search.test.tsx}`, `frontend/src/app/(site)/tags/[name]/page.tsx`, `frontend/src/locales/{tg,ru,en}/search.json`.
- **Тағйир:** `backend/src/app.ts` (пайваст), `backend/src/core/access.ts` (`export`), `backend/src/modules/posts/hashtags.ts` (D4), `frontend/src/features/search/search-page.tsx`, `frontend/src/features/follow/api.ts` (D7), `frontend/src/locales/{tg,ru,en}/pages.json` (матни кӯҳна меравад), `frontend/src/shell/pages.test.tsx` (`[024-AC5]`), `frontend/src/test/fake-server.ts`, `README.md`.

## Tasks

- [x] T1 — Ҷустуҷӯи одамон дар сервер · AC: 014-AC1, 014-AC2, 014-AC3, 014-AC4, 014-AC5, 014-AC14, 014-AC15 · files: backend/src/modules/search/, backend/src/app.ts, backend/tests/search.test.ts
- [x] T2 — Hashtag ва постҳои он дар сервер · AC: 014-AC6, 014-AC7, 014-AC8, 014-AC14, 014-AC15 · files: backend/src/modules/search/, backend/src/core/access.ts, backend/src/modules/posts/hashtags.ts, backend/tests/search.test.ts
- [x] T3 — Explore дар сервер · AC: 014-AC9, 014-AC10, 014-AC14 · files: backend/src/modules/search/, backend/tests/search.test.ts
- [x] T4 — Саҳифаи «Ҷустуҷӯ»: майдон, натиҷаҳо, Explore · AC: 014-AC3, 014-AC6, 014-AC9, 014-AC11, 014-AC12, 014-AC13, 014-AC15, 014-AC16 · files: frontend/src/features/search/, frontend/src/features/follow/api.ts, frontend/src/locales/, frontend/src/shell/pages.test.tsx, frontend/src/test/fake-server.ts
- [x] T5 — Саҳифаи `/tags/[name]` · AC: 014-AC7, 014-AC13, 014-AC16 · files: frontend/src/features/search/tag-page.tsx, frontend/src/app/(site)/tags/[name]/page.tsx, frontend/src/features/search/search.test.tsx
- [x] T6 — Санҷиш дар браузер, далелҳо, README, матни PR · AC: 014-AC1, 014-AC9, 014-AC12, 014-AC16 · files: README.md, changes/014-search/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 014-AC1 | T1, T6 | тест `[014-AC1] finds a part of the username or the name, Tajik letters too`; браузер |
| 014-AC2 | T1 | тест `[014-AC2] names that start with the text come first, ten at a time, nobody twice` |
| 014-AC3 | T1, T4 | тест `[014-AC3] a private account is found, only its card` дар сервер ва сайт |
| 014-AC4 | T1 | тест `[014-AC4] email, phone, bio and captions find nothing` |
| 014-AC5 | T1 | тест `[014-AC5] _ % and \ are simple characters` |
| 014-AC6 | T2, T4 | тест `[014-AC6] tags start with the text, the same tag is first, # means tags only` дар сервер ва сайт |
| 014-AC7 | T2, T5 | тест `[014-AC7] the posts of a tag, newest first, ten at a time` дар сервер ва сайт |
| 014-AC8 | T2 | тест `[014-AC8] a stranger gets no hidden post, no number and no tag, a save does not help` |
| 014-AC9 | T3, T4, T6 | тест `[014-AC9] at most 30, likes and comments together, newer first when equal` дар сервер ва сайт; браузер |
| 014-AC10 | T3 | тест `[014-AC10] only open accounts, also for a follower and the owner` |
| 014-AC11 | T4 | тест `[014-AC11] one request after the last letter, an old answer is not shown` |
| 014-AC12 | T4, T6 | тест `[014-AC12] the text stays in the address`; браузер: «Қафо» ва навсозӣ |
| 014-AC13 | T4, T5 | тест `[014-AC13] loading, empty, error with a retry` |
| 014-AC14 | T1, T2, T3 | тест `[014-AC14] a guest gets 401 everywhere` |
| 014-AC15 | T1, T2, T4 | тест `[014-AC15] empty, long and wrong texts give 400` дар сервер; ҳадди майдон дар сайт |
| 014-AC16 | T4, T5, T6 | санҷиши забонҳо (`locales.test.ts`); тест `[014-AC16]`; браузер дар 360 px, равшан ва торик |

Must NOT:

- `backend/prisma` ва `package.json`-ҳо нисбат ба `main` ягон фарқ надоранд.
- Тести `[014-AC4]` калидҳои ҷавобро пурра месанҷад: танҳо `id`, `username`, `fullName`, `avatarUrl`, `followState`.
- Ҳамаи тестҳои 005, 006 ва 010 бе тағйир мегузаранд.

## Risks

- **Collation `und-x-icu` дар базаи Render.** Дар PostgreSQL-и мо ҳаст ва кор мекунад, дар Render ҳанӯз санҷида нашудааст. Аввалин ҷустуҷӯ баъди deploy инро нишон медиҳад.
- **Бархӯрд бо 011-и Амрулло** дар `app.ts`, `core/access.ts` ва `fake-server.ts`. Ҳар тараф сатрҳои худро илова мекунад, конфликт, агар бошад, хурд аст. 011 аввал merge мешавад.
- **Вақт.** Имтиҳон 26 декабр аст. T1, T4 ва T3 муҳимтаранд; агар вақт нарасад, `/tags/[name]` (T5) дар охир мемонад, ва ман инро ошкоро мегӯям.
- **Суръат.** `strpos` ва Explore тамоми ҷадвалро мехонанд. Барои садҳо корбар ва пост кифоя аст, барои миллионҳо индекси махсус лозим мешуд.

## Log
- 2026-12-25 — сохта шуд. Тасдиқ нашудааст.
- 2026-12-25 — тасдиқи Ормон («утверждаю»), spec ва план якҷоя.
- 2026-12-25 — T1–T5 иҷро шуданд. ↔ Матн ва суроғаи саҳифа дар файли алоҳида `use-search-text.ts`. ↔ `pages.test.tsx` `[024-AC5]`, `[024-AC11]`, `[024-AC12]` ва `routes.test.tsx` `[025-AC2]` нав шуданд: майдони ҷустуҷӯ акнун кор мекунад ва матни «Ҳоло ҷустуҷӯ нест» нест.
- 2026-12-25 — T6 иҷро шуд: далелҳо, README, матни PR.
