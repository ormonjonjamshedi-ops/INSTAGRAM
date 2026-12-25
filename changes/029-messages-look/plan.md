---
status: approved
change: "029"
spec: changes/029-messages-look/spec.md
created: 2026-12-26
---

# 029 — План: ранг, реаксия, файл дарҳол, овоз

## Approach

Се қисм танҳо дар сайт мемонад (ранг, файл, овоз) ва аввал сохта мешавад, то ҳар кадомро алоҳида нашр кардан мумкин бошад. Реаксия як ҷадвали нав ва ду роҳи нав дар модули `conversations` мегирад. Китобхонаи нав лозим нест.

## Decisions

- D1 — **Ранг** чун `--background-image-my-message` дар `theme.css`, истифода танҳо дар `bubble-style.ts`. Тамоси матни сафед бо ҳарду ранг аз 4.5:1 зиёд аст.
- D2 — **Файл.** `useUploadList` тағйир намеёбад. Вақте файл `ready` мешавад, сӯҳбат онро ба `outbox` медиҳад ва аз рӯйхат мегирад. Файлҳои дар роҳ буда дар поёни сӯҳбат меистанд.
- D3 — **Сатҳи садо** бо `AnalyserNode` аз ҳамон `MediaStream`. Қуллаи зери 0.003 дар тамоми сабт хомӯшӣ ҳисоб мешавад. Бе `AudioContext`-и фаъол санҷиш намешавад.
- D4 — **Реаксия** калиди `(messageId, userId)` дорад, пас ду дархости ҳамзамон ду реаксия намесозад. Гузоштан `PUT` аст ва такрораш бехатар аст.
- D5 — **Ҳуқуқ** бо `lockMembers` ва `visibleTo`. Хабар бо `whoHears` меравад, пас радкунанда чизе намегирад. Сигнал ҳамон `changed` аст.
- D6 — **Эмодзӣ.** Сервер маҳз як эмодзии `RGI_Emoji` қабул мекунад. Рӯйхати калон дар сайт файли худи мо аст, тақрибан 100 эмодзии маъмул.
- D7 — **Ду пахш.** Кушодани сурат 250 мс интизор мешавад, то пахши дуюм маълум гардад. Барои клавиатура интизорӣ нест.

## Contracts

```prisma
model MessageReaction { messageId, userId, emoji String, createdAt   @@id([messageId, userId])   // ҳарду onDelete: Cascade }
```

```ts
type MessageView = { …; reactions: { user: UserCard; isMine: boolean; emoji: string }[] };
```

```text
PUT    /api/messages/:id/reaction   { emoji }   204   400 · 403 NOT_ACCEPTED · 404
DELETE /api/messages/:id/reaction               204   404
```

## Tasks

- [x] T1 — Ранги паёми худ · AC: 029-AC1 · files: frontend/src/styles/theme.css, frontend/src/features/messages/bubble-style.ts, frontend/src/features/messages/messages.test.tsx
- [x] T2 — Файл баъди интихоб худаш меравад · AC: 029-AC2, 029-AC3 · files: frontend/src/features/messages/
- [x] T3 — Сатҳи садо ва сабти хомӯш · AC: 029-AC4, 029-AC5 · files: frontend/src/features/messages/, frontend/src/test/fake-recorder.ts
- [x] T4 — Сервер: ҷадвал, гузоштан, гирифтан, ҳуқуқ, сигнал · AC: 029-AC7, 029-AC10, 029-AC11, 029-AC12 · files: backend/prisma/, backend/src/modules/conversations/, backend/tests/reactions.test.ts
- [x] T5 — Экран: интихоб, ду пахш, рӯйхати гузорандагон, хато · AC: 029-AC6, 029-AC7, 029-AC8, 029-AC9, 029-AC10, 029-AC13 · files: frontend/src/features/messages/
- [x] T6 — Се забон, 360 px, торик, роҳ дар браузер бо ду корбар; evidence · AC: 029-AC14 · files: frontend/src/locales/, changes/029-messages-look/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 029-AC1 | T1 | test `[029-AC1] …`; браузер |
| 029-AC2 | T2 | test `[029-AC2] …`; браузер бо сурат ва видео |
| 029-AC3 | T2 | test `[029-AC3] …` |
| 029-AC4 | T3 | test `[029-AC4] …`; дастӣ бо микрофони воқеӣ |
| 029-AC5 | T3 | test `[029-AC5] …` |
| 029-AC6 | T5 | test `[029-AC6] …` |
| 029-AC7 | T4, T5 | test `[029-AC7] …`: ду дархости ҳамзамон |
| 029-AC8 | T5 | test `[029-AC8] …` |
| 029-AC9 | T5 | test `[029-AC9] …` |
| 029-AC10 | T4, T5 | test `[029-AC10] …`; браузер бо ду корбар |
| 029-AC11 | T4 | test `[029-AC11] …`: бегона, блок, дархост, матни оддӣ |
| 029-AC12 | T4 | test `[029-AC12] …` |
| 029-AC13 | T5 | test `[029-AC13] …` |
| 029-AC14 | T6 | test `[029-AC14] …`; браузер |

## Risks

- Имтиҳон имрӯз аст. T1–T3 танҳо сайтро иваз мекунанд ва Render-ро намехоҳанд. T4 migration дорад. Vercel баъди merge худаш нав мешавад, Render бо даст: то он вақт сайт бояд паёми бе `reactions`-ро бехато нишон диҳад, танҳо реаксия кор намекунад (тест дар T5).
- Сабаби овози хомӯш бо микрофони воқеӣ тасдиқ нашудааст. T3 хатои хомӯширо намоён мекунад, вале микрофони вайрон ё хомӯшро ислоҳ карда наметавонад.
- Шохаи 018 низ migration дорад: он бояд баъди ин аз `main` нав шавад.

## Log
- 2026-12-26 — сохта шуд.
- 2026-12-26 — Ормон тасдиқ кард («утверждаю»).
- 2026-12-26 — T2: ба `useUploadList` амали нави `take` илова шуд (D2 гуфта буд, ки тағйир намеёбад): `remove` файлҳои зиёда аз 10-ро мепартояд, дар сӯҳбат онҳо бояд ҳама раванд. Рафтори дигар саҳифаҳо ҳамон аст. `attached-files.tsx` барои комментҳо мемонад.
- 2026-12-26 — T6: дар браузер ду камбуд ёфт ва ислоҳ шуд: скролли зиёдатӣ дар қатори эмодзӣ, ва ҷудошавии матн ҳангоми ду пахш.
- 2026-12-26 — рақамҳо иваз шуданд: 026 ба 029, CR-024 ба CR-028. Рақамҳои пештараро дар main корҳои дигар гирифтанд. Мазмун тағйир наёфт.
