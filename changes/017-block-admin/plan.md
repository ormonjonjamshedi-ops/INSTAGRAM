---
status: approved
change: "017"
spec: changes/017-block-admin/spec.md
created: 2026-12-25
---

# 017 — План: блок, шикоят ва админ

## Approach

Ҳуқуқи дидан қариб ҳама ҷо аз `core/access.ts` мегузарад, барои ҳамин блок дар он ҷо як шарт аст: `notBlocked`. Ҷойҳое, ки ин файлро намепурсанд (SQL-и ҷустуҷӯ ва Explore, рӯйхатҳои одамон, комментҳо, сӯҳбатҳо), ҳамон шартро алоҳида мегиранд. Аз база танҳо ду ҷадвали нав лозим аст: `Block` ва `Report`; `User.role` ва `User.bannedAt` аз 001 ҳастанд.

Кор се қадам дорад: блок, шикоят, админ. Баъди ҳар қадам сайт кор мекунад ва онро ба `main` бурдан мумкин аст.

## Decisions

- D1 — **`notBlocked(viewerId)`** шарти Prisma барои `User` аст: на ӯ маро блок кардааст, на ман ӯро. `openTo` онро дар дохили худ мегирад, пас story, ҷустуҷӯи hashtag ва профил худашон дуруст мешаванд. Дар `visiblePosts` ва `canReactToPost` муаллифи пост алоҳида месанҷем: захира ва репост истисно медиҳанд (R-024), вале блок аз онҳо болотар аст.
- D2 — **SQL-и худамон** (ҷустуҷӯи одамон, Explore, рӯйхати сӯҳбатҳо) як порчаи умумӣ `blockedWith(viewerId, column)` мегирад, ки дар `core/access.ts` меистад. Пас қоида дар ду намуд, вале дар як файл аст.
- D3 — **404, на 403.** `canViewContent` барои аккаунти пӯшида `403 PRIVATE_ACCOUNT` медиҳад, ва ин мавҷудияти аккаунтро мегӯяд. Чор рӯйхати профил (постҳо, reels, репостҳо, одамон) пеш аз он `refuseBlocked`-ро мепурсанд, ки 404 медиҳад (AC2, AC9).
- D4 — **Профил барои блоккунанда.** `getProfile` ба блоккунанда `isBlocked: true` ва танҳо ном, username, суратро медиҳад: bio холӣ, телефон `null`, шумораҳо 0, `canViewContent: false`. Барои одами блокшуда 404. Агар ҳарду якдигарро блок карда бошанд, ҳар кас тугмаи худро мебинад.
- D5 — **Блок ва follow дар як лаҳза.** Блок сатри ҳарду корбарро бо тартиби `id` мебандад, сатри `Block`-ро месозад ва follow-ҳоро нест мекунад. `follow()` аллакай сатри одамро мебандад, баъди он блокро месанҷад. Пас ё follow нест мешавад, ё follow рад мешавад. Фиристодани паём сӯҳбатро мебандад ва блокро дар ҳамон transaction месанҷад.
- D6 — **Комментҳо.** `visibleComments(viewerId)`: муаллифи коммент ва муаллифи комменти болоӣ блок нестанд. Ҳамин шарт рӯйхат, ҷавобҳо ва ҳар ду шумораро (дар пост ва дар коммент) медиҳад, пас рақам ва рӯйхат ҳамеша баробаранд. Like-ҳои кӯҳна дар рақами like мемонанд, вале ном дар рӯйхат намебарояд.
- D7 — **Сӯҳбат.** Сатрҳои сӯҳбат иваз намешаванд, танҳо пинҳон мешаванд, пас баъди бекор кардани блок ҳама чиз бармегардад. `lockMembers` барои блок 404 медиҳад, яъне қабул, рад, хондан, навиштан ва нест кардан якбора баста мешаванд. Блок ба равзанаҳои ҳарду «сӯҳбат иваз шуд» мефиристад, ин ҳамон сигнали оддӣ аст ва сабабро намегӯяд.
- D8 — **`Report`.** `accusedId` соҳиби чиз аст, `postId` ва `commentId` баъди нест шудан холӣ мешаванд, пас таърих мемонад. `kind` мегӯяд, ки шикоят аз чӣ буд. Шикояти такрориро сервер дар transaction-и бо сатри шикояткунанда бандшуда месанҷад (AC15).
- D9 — **Қарори админ** аз рӯи `id`-и шикоят меояд, вале ҳамаи шикоятҳои нави ҳамон чизро мебандад. Шикоятҳо `FOR UPDATE` гирифта мешаванд: агар админи дигар пештар қарор карда бошад, ҷавоб `409 ALREADY_CLOSED` аст (AC26).
- D10 — **Админ чиро мебинад.** Рӯйхати админ постро бо `toPostViews` месозад, бе санҷиши ҳуқуқ. Файли постро `findFile` ба админ танҳо вақте медиҳад, ки аз ҳамин пост шикоят ҳаст (AC18). Саҳифаи худи пост ва профили пӯшида барои админ кушода намешавад.
- D11 — **Манъ.** Дар як transaction: `bannedAt`, нест кардани ҳамаи `Session`. `requireUser` ва `live.server` низ `bannedAt: null` мехоҳанд, пас сессияе, ки дар ҳамон лаҳза сохта шуд, кор намекунад. Баъди commit `closeLines` пайвастҳои фавриро мебандад. Даромадан баъди пароли дуруст `403 ACCOUNT_BANNED` медиҳад.
- D12 — **Кӣ админ аст.** `requireAdmin` баъди `requireUser` меистад ва ба дигарон 404 медиҳад. `/api/me` майдони `isAdmin` мегирад. Ҳуқуқ танҳо бо SQL дода мешавад, фармони он дар README аст (R-075).
- D13 — **Экранҳо** `Dialog`-и мавҷударо истифода мебаранд. Барои пост, коммент, reel ва профил як равзанаи `ReportDialog` ҳаст. Баъди блок ва бекор кардани он ҳамаи маълумоти сайт, ғайр аз `['me']`, аз нав пурсида мешавад.
- D14 — **Як migration-и нав**, танҳо илова (ADR-0003). 016 як сутуни худро дар `User` илова мекунад, тартиби ин ду migration муҳим нест.

## Contracts

```prisma
enum ReportKind   { POST COMMENT USER }
enum ReportReason { SPAM ABUSE INAPPROPRIATE OTHER }
enum ReportStatus { NEW RESOLVED REJECTED }

model Block  { blockerId, blockedId, createdAt   @@id([blockerId, blockedId])  @@index([blockedId]) }   // Cascade
model Report { id, kind, reason, status @default(NEW), createdAt, closedAt?,
               reporterId String? (SetNull), accusedId (Cascade), postId? (SetNull), commentId? (SetNull)
               @@index([status, createdAt])  @@index([postId])  @@index([commentId])  @@index([accusedId]) }
```

```ts
// backend/src/core/access.ts
notBlocked(viewerId): Prisma.UserWhereInput
visibleComments(viewerId): Prisma.CommentWhereInput
blockedWith(viewerId, column: Prisma.Sql): Prisma.Sql            // EXISTS (...) барои SQL-и худамон
refuseBlocked(db, viewerId, ownerId): Promise<void>              // 404

type Profile = { …; isBlocked: boolean };                        // ман ӯро блок кардаам
type Me      = { …; isAdmin: boolean };
type ReportView = {
  id: string; kind: 'POST' | 'COMMENT' | 'USER'; reason: 'SPAM' | 'ABUSE' | 'INAPPROPRIATE' | 'OTHER';
  status: 'NEW' | 'RESOLVED' | 'REJECTED'; createdAt: string;
  accused: UserCard & { isBanned: boolean; isAdmin: boolean };
  post: PostView | null; comment: { id: string; text: string } | null;   // null: нест шудааст ё намуди дигар
};
```

```text
PUT    /api/users/:id/block               204   400 CANNOT_BLOCK_SELF · 404
DELETE /api/users/:id/block               204
GET    /api/me/blocked?cursor&limit       200 { items: UserCard[], nextCursor }
POST   /api/reports  { kind, id, reason } 204   400 CANNOT_REPORT_SELF, VALIDATION_ERROR · 404

Танҳо админ, ба дигарон 404:
GET    /api/admin/reports?box=new|closed&cursor&limit   200 { items: ReportView[], nextCursor }
POST   /api/admin/reports/:id/delete      204   400 (шикоят аз аккаунт) · 404 · 409 ALREADY_CLOSED
POST   /api/admin/reports/:id/reject      204   404 · 409 ALREADY_CLOSED
POST   /api/admin/reports/:id/ban         204   403 CANNOT_BAN_ADMIN · 404 · 409 ALREADY_CLOSED
GET    /api/admin/banned?cursor&limit     200 { items: UserCard[], nextCursor }
DELETE /api/admin/banned/:userId          204

POST   /api/auth/login                    … · 403 ACCOUNT_BANNED
Ҳама бе сессия                            401 UNAUTHENTICATED
```

Саҳифаҳо: `/settings/blocked`, `/admin/reports`, `/admin/banned`.

## Files

- **Нав:** `backend/src/modules/blocks/`, `backend/src/modules/reports/`, `backend/src/modules/admin/`, як migration, `backend/tests/{blocks,reports,admin}.test.ts`, `frontend/src/features/{blocks,reports,admin}/`, се саҳифа дар `frontend/src/app/(site)/`, `frontend/src/locales/{tg,ru,en}/moderation.json`.
- **Тағйир:** `schema.prisma`, `app.ts`, `core/access.ts`, `core/auth.ts`, сервисҳои `follows`, `search`, `posts`, `reposts`, `reels`, `likes`, `stories`, `comments`, `conversations`, `users`, `media`, `auth.routes.ts`, `live.server.ts`; дар сайт профил, `post-card`, `comment-menu`, `reel-menu`, `more-menu`, `use-me.ts`, `form.json`.

## Tasks

### Қадами 1: блок
- [x] T1 — Ҷадвалҳои `Block` ва `Report`; маълумоти мавҷуда мемонад · AC: 017-AC12, 017-AC15 · files: backend/prisma/schema.prisma, backend/prisma/migrations/, backend/tests/database.test.ts
- [x] T2 — Блок кардан, бекор кардан, рӯйхат, профил, follow · AC: 017-AC1, 017-AC2, 017-AC3, 017-AC8, 017-AC9, 017-AC10, 017-AC11, 017-AC12 · files: backend/src/modules/blocks/, backend/src/core/access.ts, backend/src/modules/users/users.service.ts, backend/src/modules/follows/follows.service.ts, backend/src/app.ts, backend/tests/blocks.test.ts
- [x] T3 — Пинҳон кардани постҳо, reels, story, файлҳо ва одамон · AC: 017-AC2, 017-AC4, 017-AC5, 017-AC8, 017-AC10 · files: backend/src/core/access.ts, backend/src/modules/, backend/tests/blocks.test.ts
- [x] T4 — Комментҳо, шумораҳо ва сӯҳбат · AC: 017-AC6, 017-AC7, 017-AC8, 017-AC9, 017-AC10 · files: backend/src/modules/comments/, backend/src/modules/posts/posts.service.ts, backend/src/modules/conversations/, backend/tests/blocks.test.ts
- [x] T5 — Экран: менюи профил, профили блокшуда, «Блокшудагон» · AC: 017-AC1, 017-AC3, 017-AC10, 017-AC11, 017-AC27 · files: frontend/src/features/blocks/, frontend/src/features/profile/, frontend/src/shell/more-menu.tsx, frontend/src/app/(site)/settings/blocked/page.tsx, frontend/src/locales/

### Қадами 2: шикоят
- [x] T6 — Шикоят дар сервер · AC: 017-AC13, 017-AC14, 017-AC15, 017-AC16 · files: backend/src/modules/reports/, backend/src/app.ts, backend/tests/reports.test.ts
- [x] T7 — Экран: «Шикоят» дар пост, reel, коммент ва профил · AC: 017-AC13, 017-AC15 · files: frontend/src/features/reports/, frontend/src/features/post/post-card.tsx, frontend/src/features/reels/reel-menu.tsx, frontend/src/features/comments/, frontend/src/features/profile/

### Қадами 3: админ
- [x] T8 — Ҳуқуқи админ, рӯйхати шикоятҳо, нест кардан, рад кардан, файлҳо · AC: 017-AC17, 017-AC18, 017-AC19, 017-AC20, 017-AC24, 017-AC25, 017-AC26 · files: backend/src/core/auth.ts, backend/src/modules/admin/, backend/src/modules/media/media.service.ts, backend/src/app.ts, backend/tests/admin.test.ts
- [x] T9 — Манъ, бекор кардани манъ, даромадан ва пайвасти фаврӣ · AC: 017-AC21, 017-AC22, 017-AC23, 017-AC25 · files: backend/src/core/auth.ts, backend/src/modules/admin/, backend/src/modules/auth/auth.routes.ts, backend/src/modules/live/live.server.ts, backend/tests/admin.test.ts
- [x] T10 — Экран: «Шикоятҳо», «Манъшудагон», хатои даромадан · AC: 017-AC17, 017-AC19, 017-AC20, 017-AC21, 017-AC22, 017-AC23, 017-AC24, 017-AC26, 017-AC27 · files: frontend/src/features/admin/, frontend/src/app/(site)/admin/, frontend/src/shell/more-menu.tsx, frontend/src/features/auth/use-me.ts, frontend/src/locales/

### Охир
- [x] T11 — Се забон, равшан ва торик, 360 px, роҳ дар браузер бо се корбар; README ва evidence · AC: 017-AC1, 017-AC13, 017-AC21, 017-AC27, 017-AC28 · files: README.md, changes/017-block-admin/evidence.md, frontend/src/locales/

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 017-AC1 | T2, T5, T11 | тест `[017-AC1] …`: follow ва дархост аз ҳарду тараф; тугма ва тасдиқ дар сайт; браузер |
| 017-AC2 | T2, T3 | тест `[017-AC2] …`: ҷавоб барои блокшуда ва барои профили нестбуда айнан якест, ҳамаи рӯйхатҳо |
| 017-AC3 | T2, T5 | тест `[017-AC3] …` сервер ва сайт |
| 017-AC4 | T3 | тест `[017-AC4] …`: ҳар ҷой алоҳида, аз ҷумла захира ва репости дигарон |
| 017-AC5 | T3 | тест `[017-AC5] …`: ҷустуҷӯ, тавсияҳо, обуначиён, like, story |
| 017-AC6 | T4 | тест `[017-AC6] …`: рӯйхат ва шумора баробар; каси сеюм ҳамаро мебинад |
| 017-AC7 | T4 | тест `[017-AC7] …`: рӯйхат, дархост, шумора, кушодан, навиштан, файл |
| 017-AC8 | T2, T3, T4 | тест `[017-AC8] …`: ҳар амал аз ҳарду тараф; follow ва блок дар як лаҳза |
| 017-AC9 | T2, T4 | тест `[017-AC9] …`: дар ҷавобҳо ба блокшуда калимаи блок нест |
| 017-AC10 | T2, T3, T4, T5 | тест `[017-AC10] …`: ҳама чиз бармегардад, follow не |
| 017-AC11 | T2, T5 | тест `[017-AC11] …`: касе, ки маро блок кард, намебарояд |
| 017-AC12 | T1, T2 | тест `[017-AC12] …`: худ, нестбуда, ду бор |
| 017-AC13 | T6, T7, T11 | тест `[017-AC13] …` барои пост, reel, коммент, профил; браузер |
| 017-AC14 | T6 | тест `[017-AC14] …`: худӣ, нестбуда, пости пӯшида |
| 017-AC15 | T1, T6, T7 | тест `[017-AC15] …`: ду шикоят дар як лаҳза; баъди рад боз мумкин |
| 017-AC16 | T6 | тест `[017-AC16] …`: ҷавобҳои соҳиб пеш ва баъд якхелаанд |
| 017-AC17 | T8, T10 | тест `[017-AC17] …`: тартиб, 10-тоӣ, калидҳои ҷавоб |
| 017-AC18 | T8 | тест `[017-AC18] …`: файли пости шикоятшуда ҳа, пости дигари ҳамон аккаунт не |
| 017-AC19 | T8, T10 | тест `[017-AC19] …` |
| 017-AC20 | T8, T10 | тест `[017-AC20] …` |
| 017-AC21 | T9, T10, T11 | тест `[017-AC21] …`: сессияҳо, пайвасти фаврӣ, даромадани ҳамзамон; браузер |
| 017-AC22 | T9, T10 | тест `[017-AC22] …`: пароли дуруст ва нодуруст |
| 017-AC23 | T9, T10 | тест `[017-AC23] …` |
| 017-AC24 | T8, T10 | тест `[017-AC24] …`: ҳар дархости админ барои меҳмон ва корбари оддӣ |
| 017-AC25 | T8, T9 | тест `[017-AC25] …`: `role` дар бақайдгирӣ ва таҳрир қабул намешавад; админро манъ намешавад |
| 017-AC26 | T8, T10 | тест `[017-AC26] …`: ду админ дар як лаҳза; чизи нестшуда |
| 017-AC27 | T5, T10, T11 | тест `[017-AC27] …`; браузер |
| 017-AC28 | T11 | санҷиши забонҳо; браузер дар 360 px ва 1280 px, равшан ва торик |

Must NOT: тести калидҳои `ReportView` (бе email, телефон, санаи таваллуд, шикояткунанда); тести он ки ҷавоби админ паём надорад; ҳамаи тестҳои 001–015 бе тағйири маънояшон мегузаранд. `[002]` дар `auth.test.ts` майдони `isAdmin`-ро илова мегирад.

## Risks

- **Вақт.** Имтиҳон 26 декабр аст. Агар нарасад, қадами 1 (блок) худаш ба `main` меравад, 2 ва 3 мемонанд. Блок ба қариб ҳамаи сервисҳо мерасад, барои ҳамин пеш аз merge ҳамаи тестҳо мегузаранд.
- **Ҷойи фаромӯшшуда.** Агар модули нав постро бе `core/access` хонад, блок дар он кор намекунад. 016 ва 018 бояд `notBlocked`-ро истифода баранд, инро ба Муҳаммадалӣ ва Амрулло мегӯем.
- **Бархӯрд** бо 016 ва 018 дар `schema.prisma`, `app.ts` ва `more-menu.tsx`: ҳар тараф сатрҳои худро илова мекунад.
- **Админи аввал дар Render.** Ҳуқуқ бо SQL дар базаи Render дода мешавад, ва ин корро Ормон ё Амрулло дастӣ мекунад.
- **Суръат.** Шарти блок ба ҳар рӯйхат илова мешавад, вале барои он index ҳаст.

## Log
- 2026-12-25 — сохта шуд. Тасдиқ нашудааст.
- 2026-12-25 — Ормон тасдиқ кард («approve»), бо ҳамаи пешниҳодҳои `[ASSUMPTION]`.
- 2026-12-25 — T1–T11 тайёр. Фарқ аз D9: қарори админ сатри соҳиби чизро (`User`) қулф мекунад, на сатрҳои шикоятро. Натиҷа ҳамон аст: аз ду қарори ҳамзамон танҳо якумаш мегузарад.
