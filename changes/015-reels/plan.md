---
status: approved
change: "015"
spec: changes/015-reels/spec.md
created: 2026-12-25
---

# 015 — План: Reels

## Approach

Як PR. Сервер рӯйхатҳоро медиҳад, боқимонда амалҳо (like, коммент, репост, захира, follow) аллакай ҳастанд ва дубора навишта намешаванд. База тағйир намеёбад.

## Decisions

- D1 — «Reel» шарти база аст: файл бо `kind = VIDEO` ҳаст ва файли дигар нест (`position > 0` ё `IMAGE`). Ҳуқуқ аз `visiblePosts` дар `core/access.ts`.
- D2 — Варақзанӣ бо CSS `scroll-snap` (`mandatory`, `snap-stop: always`), бе китобхонаи нав. Reel-и ҷорӣ бо `IntersectionObserver` муайян мешавад.
- D3 — Танҳо reel-ҳои ҳамсоя `<video>` доранд, то хотира ва шабака сарф нашавад.
- D4 — Пахши якум 250 мс интизор мешавад: агар дуюм ояд, like, вагарна таваққуф. Зиёда аз 350 мс доштан дар канор 2x аст.
- D5 — `changeInFeed` ба рӯйхатҳои reels ҳам мерасад, пас like ва репост дарҳол намоён мешаванд. Ҳангоми like рӯйхати кушода аз нав тартиб дода намешавад, то reel аз зери ангушт нагурезад.
- D6 — `/reels/<id>` постро ҷудо мепурсад ва пеш аз рӯйхат мегузорад.
- D7 — Рангҳои рӯи видео сафед ва сиёҳ мебошанд, дар ҳарду намуд якхела (R-049).

## Contracts

```text
GET /api/reels?tab=all|friends&limit&cursor   200 { items: ReelView[], nextCursor }
GET /api/posts/:id/likes?limit&cursor         200 { items: Person[], nextCursor }   404 барои пинҳон
GET /api/users/:username/reels                200 { items: PostView[], nextCursor }   403, 404
GET /api/me/liked-reels                       200 { items: PostView[], nextCursor }
Ҳама бе сессия                                401 UNAUTHENTICATED

ReelView = { post: PostView; followState: FollowState; likedBy: UserCard[] }   // likedBy: танҳо обунаҳои ман, то 3
```

## Files

- **Нав:** `backend/src/modules/reels/`, `backend/tests/reels.test.ts`, `frontend/src/features/reels/` (рӯйхат, як reel, видео, тугмаҳо, рӯйхати like, тестҳо), `frontend/src/app/(site)/reels/[id]/page.tsx`, `frontend/src/locales/{tg,ru,en}/reels.json`, `tz/changes/CR-014.md`.
- **Тағйир:** `backend/src/app.ts`, `backend/src/modules/likes/`, `backend/src/modules/follows/follows.service.ts` (export), `frontend/src/features/feed/api.ts`, `frontend/src/features/profile/profile-page.tsx` (ду таб), `frontend/src/shell/site-frame.tsx` (AC23), `frontend/src/test/fake-server.ts`, тестҳои саҳифаи холии Reels.

## Tasks

- [ ] T1 — Рӯйхатҳои reels дар сервер · AC: 1, 2, 3, 21, 22, 25
- [ ] T2 — Рӯйхати like-гузорҳо дар сервер · AC: 14, 25
- [ ] T3 — Саҳифа, варақзанӣ, видео · AC: 4–11, 23
- [ ] T4 — Like бо ду пахш ва рӯйхати like · AC: 12, 13, 14
- [ ] T5 — Амалҳои дигар · AC: 15–19
- [ ] T6 — Линк ва табҳои профил · AC: 20, 21, 22
- [ ] T7 — Браузер бо видеоҳои воқеӣ, 360 px ва компютер, се забон, ду намуд; далелҳо · AC: 5, 6, 12, 23, 24

Ҳар AC тести `[015-ACn]` дорад; AC 5, 6, 12, 23, 24 ғайр аз ин дар браузер санҷида мешаванд.

## Risks

- **Вақт.** Имтиҳон 26 декабр аст. Аввал T1, T3, T4, баъд дигарон. Агар чизе нарасад, ошкоро гуфта мешавад.
- **Додаҳои намоишӣ видео надоранд** (022): то касе видео нагузорад, саҳифа холӣ аст.
- **Видео аз PostgreSQL** дар сервери ройгон меояд: дар сайти нашршуда оғоз метавонад суст бошад.
- **Render** баъди merge «Manual Deploy» мехоҳад.

## Log
- 2026-12-25 — сохта шуд, аз рӯи `main` c6fea93. Тасдиқ нашудааст.
- 2026-12-25 — тасдиқи Муҳаммадалӣ («Утверждаю»), spec ва план якҷоя.
