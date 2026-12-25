---
status: approved
change: "016"
spec: changes/016-notifications/spec.md
created: 2026-12-25
---

# 016 — План: Огоҳиномаҳо

## Approach

Огоҳинома нусхаи алоҳида надорад. Модули нави `notifications` чор ҷадвали мавҷударо мехонад: `PostLike`, `CommentLike`, `Comment`, `Follow`. Дар база танҳо як чиз нигоҳ дошта мешавад: корбар то кадом лаҳза огоҳиномаҳоро дидааст.

Як PR. Код танҳо баъди (1) тасдиқи spec ва план, (2) тасдиқи CR-015 аз ҷониби Ормон, (3) ба `main` даромадани 013 ва 015 сар мешавад.

## Decisions

- D1 — Рӯйхат аз ҷадвалҳои мавҷуда, бе ҷадвали `Notification`. Like-и гирифта, комменти нестшуда ва аккаунти нестшуда худ аз рӯйхат мераванд (AC7, AC8), модулҳои `likes`, `comments`, `follows` даст намехӯранд. Нархи он: чор дархост ба база ба ҷойи як; барои 10 корбар (R-083) кофист.
- D2 — «Хонда» = `createdAt <= User.notificationsSeenAt`. `null` маънои «ягон бор накушодааст» дорад (AC12).
- D3 — Сайт баъди нишон додани рӯйхат вақти навтарин огоҳиномаи **намоёнро** мефиристад, на «ҳозир». Чизе, ки дар байн омад, нахонда мемонад (AC13). Сервер вақтро танҳо ба пеш мебарад ва аз соати худ дуртар намегузорад.
- D4 — Тартиб: `createdAt` аз нав ба кӯҳна, баъд рақами намуд, баъд id-ҳо. `cursor` ҳамаи инро дорад, зеро додаҳои намоишӣ вақтҳои якхела доранд. Ҳар манбаъ `limit + 1` сатр медиҳад, баъд якҷоя мешаванд (AC9). `makeCursor`-и `core/page.ts` танҳо сана ва як id дорад, барои ҳамин модул cursor-и худро месозад, мисли `comments`.
- D5 — Ҳуқуқ аз `core/access`: барои коммент дар пости дигарон `post: visiblePosts(me)` (AC14). Санҷиши худӣ навишта намешавад.
- D6 — Рақами меню = дархостҳои `PENDING` + нахондаҳо бе `PENDING`. Дархост дар рӯйхат низ ҳаст, вале дар рақам як бор (AC10). Ин ҳисоб дар `GET /me/notifications/count` аст, `useRequestCount` барои сатри «Дархостҳо» мемонад.
- D7 — Сайт `seenAt`-и боркунии аввалро то баромадан нигоҳ медорад, то навҳо баъди «хонда» шудан ҷудо намоён монанд (AC11). Барои ҳамин сервер `isUnread`-и алоҳида намедиҳад: сайт `createdAt`-ро бо `seenAt` муқоиса мекунад.
- D8 — Китобхонаи нав лозим нест. Рақам ҳар дақиқа пурсида мешавад, мисли ҳозира.
- D10 — Гурӯҳҳоро сайт месозад, зеро «имрӯз» ба соати корбар вобаста аст.
- D9 — Баъди қабул `Follow.createdAt` вақти дархост мемонад. Пас «шуморо follow кард» дар ҷойи дархост меистад ва худи корбарро аз нав огоҳ намекунад.

## Database

`backend/prisma/migrations/20261225160000_notifications/migration.sql`, аз `schema.prisma` сохта мешавад:

```sql
ALTER TABLE "User" ADD COLUMN "notificationsSeenAt" TIMESTAMP(3);
```

Санҷиши пешакӣ, 2026-12-25: `prisma migrate diff` аз `main` c6fea93 маҳз ҳамин як сатрро дод. Баъд аз 013 дар базаи дорои корбар иҷро шуд: корбар монд, фарқ бо `schema.prisma` нест.

## Contracts

```ts
type NotificationView = {
  key: string;                       // "0:<userId>:<postId>": рақами ҷадвал ва калиди сатр
  type: "POST_LIKE" | "COMMENT_LIKE" | "COMMENT" | "REPLY" | "FOLLOW" | "FOLLOW_REQUEST";
  actor: UserCard;
  createdAt: string;
  post: { id: string; cover: { kind: "IMAGE" | "VIDEO"; url: string } | null } | null;  // null барои follow
  text: string | null;               // то 100 аломати коммент, барои дигарон null
  followState: FollowState | null;   // танҳо барои FOLLOW
};
```

```text
GET  /api/me/notifications?cursor&limit   200 { items, nextCursor, seenAt }
GET  /api/me/notifications/count          200 { total }
PUT  /api/me/notifications/seen  { until }  204       400 VALIDATION_ERROR
Ҳама бе сессия                            401 UNAUTHENTICATED
```

Манбаъҳо (`me` = корбар):

| Намуд | Шарт |
|---|---|
| `POST_LIKE` | `post.authorId = me`, `userId ≠ me` |
| `COMMENT_LIKE` | `comment.authorId = me`, `userId ≠ me`, `comment.post` намоён |
| `REPLY` / `COMMENT` | `authorId ≠ me` ва (`post.authorId = me` ё (`parent.authorId = me` ва пост намоён)). `REPLY`, агар `parent.authorId = me`, вагарна `COMMENT` |
| `FOLLOW` / `FOLLOW_REQUEST` | `targetId = me`, аз рӯи `status` |

## Files

- **Нав:** `backend/src/modules/notifications/{notifications.routes,notifications.schema,notifications.service}.ts`, `backend/tests/notifications.test.ts`, `backend/prisma/migrations/20261225160000_notifications/migration.sql`, `frontend/src/features/notifications/{api.ts,notification-item.tsx,notifications.test.tsx}`, `frontend/src/locales/{tg,ru,en}/notifications.json`.
- **Тағйир:** `backend/prisma/schema.prisma` (як сатр), `backend/src/app.ts`, `frontend/src/features/notifications/notifications-page.tsx`, `frontend/src/features/follow/api.ts` (баъди қабул ва рад рақам нав мешавад), `frontend/src/shell/side-menu.tsx` (рақам), `frontend/src/test/fake-server.ts`, `frontend/src/features/follow/follow.test.tsx` ва `frontend/src/shell/pages.test.tsx` (манбаи рақам), `README.md`, `tz/features.md`, `tz/changes/CR-015.md`.

`schema.prisma`, `app.ts` ва `shell/` файлҳои умумӣ мебошанд, барои онҳо розигии Ормон лозим аст (architecture, қисми 4).

## Tasks

- [x] T1 — Сутун ва migration · AC: 016-AC12 · files: backend/prisma/
- [x] T2 — Рӯйхат: чор манбаъ, тартиб, cursor, ҳуқуқ · AC: 016-AC1…AC9, 016-AC14, 016-AC15, 016-AC16 · files: backend/src/modules/notifications/, backend/src/app.ts
- [x] T3 — Рақам ва «хонда» дар сервер · AC: 016-AC10, 016-AC11, 016-AC12, 016-AC13, 016-AC15, 016-AC16 · files: backend/src/modules/notifications/
- [x] T4 — Саҳифа · AC: 016-AC9, 016-AC11, 016-AC13, 016-AC17, 016-AC18 · files: frontend/src/features/notifications/
- [x] T5 — Рақам дар меню · AC: 016-AC10, 016-AC11 · files: frontend/src/shell/side-menu.tsx, frontend/src/features/follow/api.ts
- [x] T7 — Гурӯҳҳо ва тугмаи обуна · AC: 016-AC20, 016-AC21 · files: backend/src/modules/notifications/, frontend/src/features/notifications/
- [x] T6 — Браузер, се забон, далелҳо, README, матни PR · AC: 016-AC19 · files: README.md, changes/016-notifications/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 016-AC1 | T2 | тест `[016-AC1] a like on my post` |
| 016-AC2 | T2 | тест `[016-AC2] a like on my comment and on my reply` |
| 016-AC3 | T2 | тест `[016-AC3] a comment and a reply under my post, with the text` |
| 016-AC4 | T2 | тест `[016-AC4] a reply to my comment comes once, also when the post is mine` |
| 016-AC5 | T2 | тест `[016-AC5] a follow, a request, and a request that was accepted` |
| 016-AC6 | T2 | тест `[016-AC6] my own actions and a repost give nothing` |
| 016-AC7 | T2 | тест `[016-AC7] like, unlike, like again: one row with the new time` |
| 016-AC8 | T2 | тест `[016-AC8] what is deleted leaves the list and the number` |
| 016-AC9 | T2, T4 | тест `[016-AC9] new first, ten at a time, equal times lose nothing` |
| 016-AC10 | T3, T5 | тест `[016-AC10] requests and unread in one number, a request counts once, 99+` |
| 016-AC11 | T3, T4, T5 | тест `[016-AC11] opening the page clears the number, the new ones stay marked` |
| 016-AC12 | T1, T3 | тест `[016-AC12] before the first visit everything is unread` |
| 016-AC13 | T3, T4 | тест `[016-AC13] a failed list and a later event stay unread` |
| 016-AC14 | T2, T3 | тест `[016-AC14] a hidden post gives no row, no text and no number` |
| 016-AC15 | T2, T3 | тест `[016-AC15] only my own notifications and my own mark` |
| 016-AC16 | T2, T3 | тест `[016-AC16] a guest gets 401 everywhere` |
| 016-AC17 | T4 | тест `[016-AC17] every kind opens its own page` |
| 016-AC18 | T4 | тест `[016-AC18] loading, empty, error; the requests line still works` |
| 016-AC20 | T7 | тест `[016-AC20] today and yesterday by the calendar of the browser…` ва `[016-AC20] the next ten continue their group…` |
| 016-AC21 | T7 | тест `[016-AC21]` дар сервер ва сайт |
| 016-AC19 | T6 | `locales.test.ts`; браузер дар 360 px ва 1280 px, равшан ва торик |

Must NOT: тести AC1 калидҳои `actor`-ро месанҷад (бе email, телефон, санаи таваллуд); тести AC14 матни комменти пинҳонро; тестҳои 006, 008 ва 009 бояд гузаранд.

## Risks

- 013 ҳанӯз дар `main` нест ва метавонад `schema.prisma`, `app.ts` ва менюро иваз кунад. Пеш аз T1 шоха аз `main`-и нав гирифта ва номи migration баъди 013 гузошта мешавад.
- Ду тести мавҷуда (006-AC7, 006-AC10) рақамро аз `/me/follow-requests` мегиранд. Онҳо ба суроғаи нав мегузаранд, маънояшон тағйир намеёбад.
- Агар вақт нарасад, аввал суратчаи пост дар сатр (`cover`) партофта мешавад.
