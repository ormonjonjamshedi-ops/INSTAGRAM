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
- D5 — Reel-и кушода постро аз `['post', id]` мехонад. Like, репост, захира ва коммент ҳамин калидро аллакай нав мекунанд, пас тағйир дарҳол намоён аст, ва тартиби рӯйхат дар вақти тамошо иваз намешавад.
- D6 — `/reels/<id>` постро ҷудо мепурсад ва пеш аз рӯйхат мегузорад.
- D7 — Рангҳои рӯи видео сафед ва сиёҳ мебошанд, дар ҳарду намуд якхела (R-049).

## Contracts

```text
GET /api/reels?tab=all|friends&limit&cursor   200 { items: ReelView[], nextCursor }
GET /api/reels/:id                            200 { reel: ReelView }   404 барои пинҳон ва барои посте, ки reel нест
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

- [x] T1 — Рӯйхатҳои reels дар сервер · AC: 1, 2, 3, 21, 22, 25
- [x] T2 — Рӯйхати like-гузорҳо дар сервер · AC: 14, 25
- [x] T3 — Саҳифа, варақзанӣ, видео · AC: 4–11, 23
- [x] T4 — Like бо ду пахш ва рӯйхати like · AC: 12, 13, 14
- [x] T5 — Амалҳои дигар · AC: 15–19
- [x] T6 — Линк ва табҳои профил · AC: 20, 21, 22
- [x] T7 — Браузер бо видеоҳои воқеӣ, 360 px ва компютер, се забон, ду намуд; далелҳо · AC: 5, 6, 12, 23, 24

Ҳар AC тести `[015-ACn]` дорад; AC 5, 6, 12, 23, 24 ғайр аз ин дар браузер санҷида мешаванд.

## Risks

- **Вақт.** Имтиҳон 26 декабр аст. Аввал T1, T3, T4, баъд дигарон. Агар чизе нарасад, ошкоро гуфта мешавад.
- **Додаҳои намоишӣ видео надоранд** (022): то касе видео нагузорад, саҳифа холӣ аст.
- **Видео аз PostgreSQL** дар сервери ройгон меояд: дар сайти нашршуда оғоз метавонад суст бошад.
- **Render** баъди merge «Manual Deploy» мехоҳад.

## Log
- 2026-12-25 — сохта шуд, аз рӯи `main` c6fea93. Тасдиқ нашудааст.
- 2026-12-25 — тасдиқи Муҳаммадалӣ («Утверждаю»), spec ва план якҷоя.
- 2026-12-25 — T1–T7 иҷро шуданд. ↔ D5: ба ҷойи тағйири `changeInFeed` роҳи соддатар. ↔ `GET /api/reels/:id` илова шуд (AC20). ↔ `CommentsWindow` параметри `isOverReel` гирифт: видео ду бор нишон дода намешавад. ↔ Тестҳои 003-AC4, 003-AC7, 024-AC6 ва 024-AC10 мувофиқи табҳои нав ва Reels-и нав иваз шуданд. ↔ Дар телефон табҳои профил танҳо нишона доранд: барои панҷ ном ҷой нест.
- 2026-12-25 — Ормон: Reels, ду пахш ва рӯйхати like-ҳо ҳозир; reel дар паём баъди 013 ва 016.
- 2026-12-25 — T8, илова бо дархости Муҳаммадалӣ: менюи «•••» (AC26–AC30). Файлҳои нав: `interests.ts`, `playback.ts`. Нишонаҳои «Ҷолиб аст / нест» дар `localStorage`, барои ҳар корбар алоҳида; сервер ва база тағйир наёфт.
- 2026-12-25 — T9, илова: фиристодани reel (AC31–AC34). Паёми навъи `POST` аз 013 истифода мешавад, база тағйир намеёбад. Файлҳои нав: `reels/reel-share.tsx`, `messages/send-post.ts` (аз `share-dialog.tsx` бароварда шуд, то ҳар ду равзана як қоида дошта бошанд). Ҷавоби сервер барои пост дар паём майдони `isReel` гирифт.
