---
status: approved
change: "033"
spec: changes/033-messages-more/spec.md
created: 2026-12-26
---

# 033 — План: чизҳои нави паёмҳо

## Approach

Панҷ қисм як-як сохта мешаванд, ва ҳар қисм (сервер, сайт, тестҳо) алоҳида тайёр мешавад: агар вақт нарасад, қисмҳои тайёр мемонанд. Тартиб: «менависад» ва @ном, баъд хомӯш ва нест кардан, баъд фиристодан, охирин «1 бор дидан». Ҳуқуқҳо аз ҳамон ҷойҳо гирифта мешаванд, ки паёмҳо доранд (`lockMembers`, `visibleTo`, `writingOf`, `canViewMessage`). Китобхонаи нав лозим нест.

## Decisions

- D1 — **«Менависад» бо дархости оддӣ** `POST …/typing`, на бо WebSocket: он ҳамон санҷиши сессия ва ҳуқуқро дорад, ва WebSocket мисли ADR-0005 танҳо аз сервер ба сайт меравад. Сайт онро на зиёдтар аз як бор дар 3 сония мефиристад. Сигнал `{ type: 'typing', conversationId, userId }` аст, бе матн ва бе ном; номро сайт аз рӯйхати аъзоён мегирад. Дар база чизе намемонад.
- D2 — **Кӣ сигналро мегирад:** дар ҷуфт танҳо вақте ҳарду `MAIN` ҳастанд; дар гурӯҳ ҳама, ғайр аз онҳое, ки бо нависанда блок доранд.
- D3 — **@ном** компоненти `LinkedText`-и 028-ро истифода мебарад. Ранги линк аз ҳубобча гирифта мешавад, то дар бунафш ҳам хоно бошад.
- D4 — **Хомӯшӣ** сутуни `isMuted` дар `ConversationMember` аст. Сервер сӯҳбати хомӯшро дар рақами меню ҳисоб намекунад; `isUnread` ҳақиқӣ мемонад, то «хонда шуд» дуруст кор кунад, ва нуқтаро сайт пинҳон мекунад.
- D5 — **Нест кардани сӯҳбат** сутуни нави `clearedUpTo` аст, на `hiddenUpTo`: вагарна аз «хонда шуд»-и тарафи дигар маълум мешуд, ки сӯҳбат нест шудааст. Ҳар ҷое, ки `hiddenUpTo`-ро месанҷад, акнун калонтарини ин дуро мегирад. Дархости қабулнашударо нест кардан намешавад: барои он «Рад кардан» ҳаст.
- D6 — **Файли паёмро** соҳибаш ҳам танҳо вақте мегирад, ки худи паёмро мебинад. Ҳоло соҳиб ҳамеша мегирад, ва ин ба 033-AC7 ва AC15 халал мерасонд.
- D7 — **Фиристодан** намуди нави фиристодани паём аст: `{ id, forwardId }`. Сервер худаш паёми аслиро мехонад ва месанҷад. Сатри нав `isForwarded` дорад, номи аслӣ на дар база ва на дар ҷавоб ҳаст.
- D8 — **Файл нусха мешавад,** зеро ҳар файл ба як паём тааллуқ дорад ва бо он нест мешавад. Барои базаи 1 ГБ ҳад лозим аст: **то 5 сӯҳбат дар як бор** (бадтарин ҳолат 5 × 15 МБ).
- D9 — **«1 бор»:** сутуни `onceKind` (`IMAGE` ё `VIDEO`) дар `Message` ва ҷадвали `OnceView` (паём, корбар, `openId`, вақт). `GET /api/media/:id` чунин файлро ба ҳеҷ кас намедиҳад, ва паём суроғаи онро надорад.
- D10 — **Кушодан** `POST /api/messages/:id/open { openId }` худи байтҳоро бармегардонад. `openId` танҳо дар хотираи саҳифа аст: бо ҳамон рақам дар 2 дақиқа такрор кардан мумкин (агар интернет канда шавад), баъди навсозии саҳифа рақам гум мешавад ва файл дигар дода намешавад.
- D11 — **Нест кардани файли «1 бор»** ҳар дақиқа дар `media.cleaner.ts`: файл меравад, вақте ҳеҷ аъзое намонд, ки паёмро мебинад, вале онро накушодааст, ва аз кушодани охирин 2 дақиқа гузашт. Баромадан, хориҷ шудан, блок ва нест кардани сӯҳбат худкор ҳисоб мешаванд.
- D12 — **Ҳолат барои фиристанда** шумораи дидагон аст. Дар дархости қабулнашуда он нишон дода намешавад, мисли «хонда шуд».
- D13 — **Файл баъди интихоб** дар болои майдон меистад: сурати хурд, «Бисёр бор» ё «1 бор», «Фиристодан». Боркунӣ фавран сар мешавад, вале паём танҳо баъди тасдиқ меравад.
- D14 — **Migration танҳо илова мекунад:** чор сутун ва як ҷадвал, маълумоти мавҷуда намемирад.

ADR лозим нест: сохти система (ADR-0005) ҳамон мемонад.

## Contracts

```prisma
model ConversationMember { isMuted Boolean @default(false); clearedUpTo Int @default(0) }
model Message            { isForwarded Boolean @default(false); onceKind MediaKind?; onceViews OnceView[] }
model OnceView           { messageId String; userId String; openId String; openedAt DateTime @default(now()); @@id([messageId, userId]) }
```

```text
POST   /api/conversations/:id/typing           204                       404
PUT    /api/conversations/:id/mute             204                       404
DELETE /api/conversations/:id/mute             204                       404
DELETE /api/conversations/:id                  204                       403 (гурӯҳ ё дархост) · 404
POST   /api/conversations/:id/messages         + { id, forwardId }       400 forwardId: INVALID
                                               + { id, mediaId, isOnce } 400 барои овоз
POST   /api/messages/:id/open { openId }       200 байтҳо, no-store      403 фиристанда · 404 · 410 ONCE_USED

ConversationView + isMuted
MessageView      + isForwarded, once: { kind, isOpened, viewCount } | null   (file = null)
WebSocket        + { type: 'typing', conversationId, userId }
```

## Files

- **Сервер:** `backend/prisma/` (як migration), `backend/src/core/access.ts`, `backend/src/modules/conversations/` (файли нав `once.service.ts`), `backend/src/modules/live/live.hub.ts`, `backend/src/modules/media/{media.service,media.cleaner}.ts`, `backend/tests/messages-more.test.ts`, `backend/tests/once.test.ts`.
- **Сайт:** `frontend/src/features/messages/` (файлҳои нав `typing-line.tsx`, `use-typing.ts`, `chat-menu.tsx`, `forward-dialog.tsx`, `once-look.tsx`, `chosen-files.tsx`), `frontend/src/features/post/linked-text.tsx`, `frontend/src/locales/{tg,ru,en}/messages.json`.

## Tasks

- [x] T1 — «Менависад…» ва @ном дар паём · AC: 033-AC1, 033-AC2, 033-AC3 · files: backend/src/modules/conversations/, backend/src/modules/live/live.hub.ts, backend/tests/messages-more.test.ts, frontend/src/features/messages/, frontend/src/features/post/linked-text.tsx, frontend/src/locales/
- [x] T2 — Хомӯш ва нест кардани сӯҳбат · AC: 033-AC4, 033-AC5, 033-AC6, 033-AC7, 033-AC16 · files: backend/prisma/, backend/src/core/access.ts, backend/src/modules/conversations/, backend/src/modules/media/media.service.ts, backend/tests/messages-more.test.ts, frontend/src/features/messages/, frontend/src/locales/
- [x] T3 — Фиристодан ба дигарӣ · AC: 033-AC8, 033-AC9, 033-AC10, 033-AC16 · files: backend/prisma/, backend/src/modules/conversations/, backend/tests/messages-more.test.ts, frontend/src/features/messages/, frontend/src/locales/
- [x] T4 — «1 бор», сервер: фиристодан, кушодан, нест кардани файл · AC: 033-AC9, 033-AC12, 033-AC13, 033-AC14, 033-AC15 · files: backend/prisma/, backend/src/modules/conversations/, backend/src/modules/media/, backend/tests/once.test.ts
- [x] T5 — «1 бор», сайт: интихоб, «Дидан», «Дида шуд» · AC: 033-AC11, 033-AC12, 033-AC13, 033-AC15, 033-AC16 · files: frontend/src/features/messages/, frontend/src/locales/
- [ ] T6 — Роҳ дар браузер бо се корбар, се забон, равшан ва торик, 360 px; README ва evidence · AC: 033-AC1, 033-AC4, 033-AC6, 033-AC8, 033-AC13, 033-AC17 · files: README.md, changes/033-messages-more/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 033-AC1 | T1, T6 | тест `[033-AC1] …`: ҷуфт, гурӯҳ, 5 сония; браузер |
| 033-AC2 | T1 | тест `[033-AC2] …` бо WebSocket-и воқеӣ: дархост, блок, бегона, дар сигнал матн нест |
| 033-AC3 | T1 | тест `[033-AC3] …` |
| 033-AC4 | T2, T6 | тест `[033-AC4] …`: рақам, нуқта, гурӯҳ; браузер |
| 033-AC5 | T2 | тест `[033-AC5] …`: танҳо худи корбар мебинад |
| 033-AC6 | T2, T6 | тест `[033-AC6] …`: тарафи дигар ва «хонда шуд»-и он бетағйир |
| 033-AC7 | T2 | тест `[033-AC7] …`: паёми нав, файли кӯҳна 404 |
| 033-AC8 | T3, T6 | тест `[033-AC8] …`: ҳар шаш намуд, ном дар ҷавоб нест |
| 033-AC9 | T3, T4 | тест `[033-AC9] …`: паёми ноаён, хабар, «1 бор» |
| 033-AC10 | T3 | тест `[033-AC10] …`: аслӣ нест шуд, қисман нарасид |
| 033-AC11 | T5 | тест `[033-AC11] …` |
| 033-AC12 | T4, T5 | тест `[033-AC12] …`: дар ҷавоб суроға нест |
| 033-AC13 | T4, T5, T6 | тест `[033-AC13] …`: `openId`-и дигар, 2 дақиқа, ду дархости ҳамзамон; браузер |
| 033-AC14 | T4 | тест `[033-AC14] …`: ҷуфт, гурӯҳ, аъзои рафта |
| 033-AC15 | T4, T5 | тест `[033-AC15] …` |
| 033-AC16 | T2, T3, T5 | тест `[033-AC16] …` |
| 033-AC17 | T6 | браузер; тесте, ки се забон калидҳои якхела доранд |

## Risks

- **Вақт:** T4 ва T5 мураккабтаранд. Агар онҳо то намоиш нарасанд, T1–T3 алоҳида ба `main` рафта метавонанд, T4–T5 дар «Not done» мемонанд.
- **Бархӯрд бо 032 (зангҳо)** дар `schema.prisma`, `messages.service.ts`, `live.hub.ts`, `live.ts`, `chat-page.tsx`. Кӣ дуюм ояд, `main`-ро мегирад ва ҳама санҷишҳоро такрор мекунад.
- **Акси экран** ва сабти экран барои «1 бор» манъ карда намешавад.
- **База 1 ГБ:** фиристодани видео онро нусха мекунад (D8).

## Log

- 2026-12-26 — сохта шуд.
