---
status: approved
change: "006"
spec: changes/006-follow/spec.md
created: 2026-12-24
---

# 006 — План, қисми 1: сервер

## Approach

Танҳо `backend/`. Аввал `core/access` сохта мешавад: як ҷой, ки мегӯяд, кӣ мӯҳтаво ва постро дида метавонад. Баъди он push ва хабар ба гурӯҳ, чунки 003, 005 ва дигарон онро интизоранд. Баъд модули `follows` бо роҳҳои follow, дархостҳо, ҳолати аккаунт, рӯйхатҳо ва тавсияҳо. Ҷадвали `Follow` ва майдони `isPrivate` аз 001 ҳастанд, migration лозим нест.

Экранҳо (қисми 2) баъди гузаштани сайт ба Next.js плани алоҳида мегиранд.

## Decisions

- D1 — `canViewContent(db, viewerId, ownerId)` ва `canViewPost(db, viewerId, postId)` танҳо `true` ё `false` медиҳанд. `db` ҳамчун параметр меояд, мисли `requireUser(db)`. Роҳ худаш `404` медиҳад.
- D2 — Истиснои R-024 дар `canViewPost` нест. Онро 010 ва 011 дар ҳамин функсия илова мекунанд.
- D3 — Follow ва ивази ҳолати аккаунт дар як вақт рӯй дода метавонанд. Барои ҳамин `PUT /users/:id/follow` дар transaction сатри соҳибро мебандад (`FOR UPDATE`), то ҳолати кӯҳнаро нахонад.
- D4 — Обунаи `ACCEPTED` ҳеҷ гоҳ ба `PENDING` барнамегардад (AC5). `PENDING` баъди кушода шудани аккаунт бо follow-и нав `ACCEPTED` мешавад (AC6).
- D5 — Рӯйхатҳои обуначиён, обунаҳо ва дархостҳо нав аввал, 10-тоӣ (Ормон, 2026-12-24). «Нав» санаи сатри `Follow` аст, яъне санаи follow ё фиристодани дархост: дар ҷадвал санаи қабул нест.
- D6 — Тавсияҳо `limit`-ро аз 1 то 10 қабул мекунанд, пешфарз 10. Қисми рости экран `limit=5` мефиристад.
- D7 — `cursor` сана ва `id`-и сатри охиринро дорад, то ду сатри як вақт гум ё такрор нашаванд.
- D8 — Шумораи дархостҳо дар ҷавоби `GET /me/follow-requests` меояд (`total`), мувофиқи architecture.md. Меню онро бо `limit=1` мегирад.
- D9 — `GET /me/privacy` илова мешавад, то ивазкунак баъди навсозии саҳифа ҳолатро донад (AC13). `meFields` дар `core/auth.ts` тағйир намеёбад. Дар architecture.md ин роҳ нест, онро дар ҳамин PR илова мекунем.
- D10 — `GET /users/:username`-ро Ормон дар 003 месозад. 006 ба ӯ `followCounts(db, userId)` медиҳад (AC29).
- D11 — Китобхонаи нав лозим нест.

## Contracts

```ts
// backend/src/core/access.ts
canViewContent(db: PrismaClient, viewerId: string, ownerId: string): Promise<boolean>
canViewPost(db: PrismaClient, viewerId: string, postId: string): Promise<boolean>

// backend/src/modules/follows/follows.service.ts
followCounts(db: PrismaClient, userId: string): Promise<{ followers: number; following: number }>

type UserCard = { id: string; username: string; fullName: string; avatarUrl: string | null };
type FollowState = 'none' | 'requested' | 'following';
type Person = UserCard & { followState: FollowState };
```

```text
PUT    /api/users/:id/follow                     200 { followState }   400 CANNOT_FOLLOW_SELF · 404 NOT_FOUND
DELETE /api/users/:id/follow                     204
GET    /api/me/follow-requests?cursor&limit      200 { items: UserCard[], nextCursor, total }
POST   /api/me/follow-requests/:userId/accept    204 · 404 NOT_FOUND
POST   /api/me/follow-requests/:userId/reject    204 · 404 NOT_FOUND
GET    /api/me/privacy                           200 { isPrivate }
PUT    /api/me/privacy          { isPrivate }    200 { isPrivate }     400 VALIDATION_ERROR
GET    /api/users/:username/followers?cursor&limit   200 { items: Person[], nextCursor }   403 PRIVATE_ACCOUNT · 404 NOT_FOUND
GET    /api/users/:username/following?cursor&limit   200 ҳамон
DELETE /api/me/followers/:userId                 204
GET    /api/users/suggestions?cursor&limit       200 { items: Person[], nextCursor }
Ҳама бе сессия                                   401 UNAUTHENTICATED
```

`followState = 'requested'` танҳо вақте, ки аккаунт ҳоло пӯшида аст; агар кушода шуда бошад, `'none'` меояд (AC22). `avatarUrl` аз `avatarId` сохта мешавад: `/api/media/<id>` ё `null`. `/users/suggestions` пеш аз `/users/:username/...` пайваст мешавад.

## Files

- **Нав:** `backend/src/core/access.ts`, `backend/src/modules/follows/follows.routes.ts`, `backend/src/modules/follows/follows.schema.ts`, `backend/src/modules/follows/follows.service.ts`, `backend/tests/access.test.ts`, `backend/tests/follows.test.ts`.
- **Тағйир:** `backend/src/app.ts` (танҳо пайвасти роҳҳо), `tz/architecture.md` (D9).

## Tasks

- [x] T1 — `core/access`: ҳуқуқи дидани мӯҳтаво ва пост. Баъди он push ва хабар ба гурӯҳ · AC: 006-AC19, 006-AC20 · files: backend/src/core/access.ts, backend/tests/access.test.ts
- [x] T2 — Follow ва бекор кардан · AC: 006-AC1, 006-AC2, 006-AC3, 006-AC4, 006-AC5, 006-AC6, 006-AC28 · files: backend/src/modules/follows/follows.routes.ts, backend/src/modules/follows/follows.service.ts, backend/src/app.ts, backend/tests/follows.test.ts
- [x] T3 — Дархостҳо: рӯйхат, шумора, қабул, рад · AC: 006-AC7, 006-AC8, 006-AC9, 006-AC10, 006-AC11 · files: backend/src/modules/follows/follows.routes.ts, backend/src/modules/follows/follows.schema.ts, backend/src/modules/follows/follows.service.ts, backend/tests/follows.test.ts
- [x] T4 — Аккаунти кушода ва пӯшида · AC: 006-AC12, 006-AC13, 006-AC14, 006-AC15 · files: backend/src/modules/follows/follows.routes.ts, backend/src/modules/follows/follows.schema.ts, backend/src/modules/follows/follows.service.ts, backend/tests/follows.test.ts, tz/architecture.md
- [x] T5 — Обуначиён, обунаҳо, нест кардани обуначӣ, шумораҳо · AC: 006-AC16, 006-AC17, 006-AC18, 006-AC29 · files: backend/src/modules/follows/follows.routes.ts, backend/src/modules/follows/follows.service.ts, backend/tests/follows.test.ts
- [x] T6 — Тавсияҳо бо `limit`, ва меҳмон дар ҳамаи роҳҳо · AC: 006-AC21, 006-AC22, 006-AC26 · files: backend/src/modules/follows/follows.routes.ts, backend/src/modules/follows/follows.service.ts, backend/tests/follows.test.ts

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 006-AC1 | T2 | test `[006-AC1] following an open account is active at once` |
| 006-AC2 | T2 | test `[006-AC2] following a private account makes a request` |
| 006-AC3 | T2 | test `[006-AC3] a follow and a request can be cancelled` |
| 006-AC4 | T2 | test `[006-AC4] nobody can follow himself` |
| 006-AC5 | T2 | test `[006-AC5] repeating changes nothing, an accepted follow stays accepted` |
| 006-AC6 | T2 | test `[006-AC6] an old request becomes active when the account is open` |
| 006-AC7 | T3 | test `[006-AC7] the owner sees only his waiting requests, newest first` |
| 006-AC8 | T3 | test `[006-AC8] accept makes a follower` |
| 006-AC9 | T3 | test `[006-AC9] reject removes the request and a new one is possible` |
| 006-AC10 | T3 | test `[006-AC10] the number follows accept, reject and cancel` |
| 006-AC11 | T3 | test `[006-AC11] a request of someone else cannot be accepted` |
| 006-AC12 | T4 | test `[006-AC12] a new account is open` |
| 006-AC13 | T4 | test `[006-AC13] the choice is stored` |
| 006-AC14 | T4 | test `[006-AC14] opening keeps the requests waiting` |
| 006-AC15 | T4 | test `[006-AC15] closing keeps the followers` |
| 006-AC16 | T5 | test `[006-AC16] lists show accepted follows only, ten at a time` |
| 006-AC17 | T5 | test `[006-AC17] a removed follower loses access to a private account` |
| 006-AC18 | T5 | test `[006-AC18] a stranger gets no lists of a private account` |
| 006-AC19 | T1 | test `[006-AC19] who may see the content` |
| 006-AC20 | T1 | test `[006-AC20] a post follows its author, a missing post is hidden` |
| 006-AC21 | T6 | test `[006-AC21] suggestions are new first, without me and my follows` |
| 006-AC22 | T6 | test `[006-AC22] a waiting person stays with the right state` |
| 006-AC23 | қисми 2 | экран, плани алоҳида |
| 006-AC24 | қисми 2 | экран, плани алоҳида |
| 006-AC25 | қисми 2 | экран, плани алоҳида |
| 006-AC26 | T6 | test `[006-AC26] a guest gets 401 everywhere` |
| 006-AC27 | қисми 2 | экран, плани алоҳида |
| 006-AC28 | T2 | test `[006-AC28] an unknown person gives 404` |
| 006-AC29 | T5 | test `[006-AC29] counts have accepted follows only` |

Must NOT:

- `frontend/` ва `schema.prisma`: `git diff --stat main` танҳо `backend/src`, `backend/tests`, `tz/architecture.md` ва `changes/006-follow` нишон медиҳад.
- Маълумоти шахсӣ: `[006-AC7]`, `[006-AC16]` ва `[006-AC21]` месанҷанд, ки email, телефон, санаи таваллуд ва hash дар ҷавоб нестанд.

## Risks

- **AC23–AC25 ва AC27 дар ин қисм исбот намешаванд.** Функсия то қисми 2 «тайёр» ҳисоб намешавад; PR инро дар «Not done» мегӯяд.
- **Бархӯрд дар `app.ts`.** 003 ҳам онро тағйир медиҳад. Мо танҳо сатрҳои пайвастро илова мекунем.
- **Роҳи `/users`.** 003 `GET /users/:username`-ро месозад. `suggestions` бояд пеш аз он пайваст шавад.

## Log
- 2026-12-24 — сохта шуд. Ормон spec-ро қабул кард ва тартибро дод: аввал `core/access`, танҳо сервер, тавсияҳо бо `limit`, рӯйхатҳо нав аввал ва 10-тоӣ.
- 2026-12-24 — тасдиқи Амрулло («утверждаю»).
- 2026-12-24 — T1 ва T2 иҷро шуданд. ↔ D3: ба ҷойи `FOR UPDATE` қулфи `FOR NO KEY UPDATE` гирифта шуд, то ду нафаре, ки ҳамзамон якдигарро follow мекунанд, ҳамдигарро банд накунанд.
- 2026-12-24 — T3–T6 иҷро шуданд. Тестҳо ва код дар як commit мераванд, барои вақт.
- 2026-12-24 — якҷоя бо `main` (943c04b, 003). `canViewContent` аз 003 мемонад, `canViewPost` илова шуд. Дар `app.ts` `followRoutes` пеш аз `usersRoutes` меистад. ↔ Тести `[003-AC3]`: `suggestions` аз рӯйхати «ёфт нашуд» гирифта шуд, чунки ин суроға акнун рӯйхати тавсияҳо аст (006-AC21). Илова: суроғаи вайрон (`%00`) 404 медиҳад, на 500.
- 2026-12-24 — D10: 003 шумораи обуначиён ва обунаҳоро худаш ҳисоб мекунад, `followCounts` ҳоло танҳо дар тест истифода мешавад.
