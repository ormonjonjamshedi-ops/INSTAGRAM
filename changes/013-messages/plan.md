---
status: approved
change: "013"
spec: changes/013-messages/spec.md
created: 2026-12-25
---

# 013 — План: паёмҳо

## Approach

Модули нави `conversations` дар сервер сӯҳбат, аъзо ва паёмро нигоҳ медорад. Ҳар аъзо ҳолати худро дорад: дархост, асосӣ ё радшуда, ва аз ҳамин муайян мешавад, ки ӯ чиро мебинад. Модули `live` пайвасти фавриро мебарад ва танҳо мегӯяд, ки кадом сӯҳбат нав шуд, маълумотро сайт бо дархости оддӣ мегирад.

Дар сайт `features/messages` рӯйхат, сӯҳбат ва майдони навиштанро дорад. Сурат ва видео `useUploadList`-и 004-ро, пост `toPostViews` ва `visiblePosts`-ро истифода мебаранд. Ҳамааш бо панҷ қадами spec сохта мешавад, баъди ҳар қадам сайт кор мекунад.

## Decisions

- D1 — **Ҳолати аъзо.** `REQUEST` ҳолати аввал аст, `MAIN` баъди навиштани худаш, қабул ё follow, `DECLINED` баъди рад. Ҳолат аз они ҳар аъзо аст, пас фиристанда дар ҷавоби сервер ҳеҷ гоҳ ҳолати гирандаро намегирад.
- D2 — **Рақами паём.** `Message.number` аз база меояд. Ҳар навиштан, рад, қабул ва хондан аввал сатри сӯҳбатро мебандад (`FOR UPDATE`), пас дар як сӯҳбат рақамҳо пайиҳаманд ва ду паёми ҳамзамон аз ҳадди AC19 гузашта наметавонанд. Тартиб, саҳифаҳо ва хондан аз рӯи рақаманд, на вақт.
- D3 — **Рад.** Паёмҳои радшуда навишта мешаванд ва фиристанда онҳоро мебинад, вале гиранда дар `DECLINED` ҳеҷ чиз намебинад. Ҳангоми бекор шудани рад `hiddenUpTo` ба рақами охирин баробар мешавад ва пештараҳо то абад пинҳон мемонанд.
- D4 — **Як паём ба аккаунти пӯшида.** Нишонаи `wasWritten` дар сатри гиранда мемонад, пас нест кардани паём ҳадро холӣ намекунад. Сервер ҳангоми фиристодан `isPrivate`-ро мехонад. Ҷавоб `403 WAIT_FOR_ACCEPT` дар дархост ва дар рад айнан якест.
- D5 — **Паём ду бор намешавад.** `id`-и паёмро браузер месозад. Агар он аллакай аз ҳамин фиристанда дар ҳамин сӯҳбат бошад, сервер паёми мавҷударо медиҳад. Ин санҷиш пеш аз ҳадди D4 меистад.
- D6 — **Як сӯҳбат барои ду нафар.** `pairKey` аз ду `id`-и ба тартибовардашуда иборат ва ягона аст. Барои гурӯҳи оянда он холӣ мемонад (R-056).
- D7 — **Follow.** `follow()` баъди сабти худ `openForFollower`-ро даъват мекунад. Дар transaction-и алоҳида, баъди commit: пас ё паёми ҳамзамон follow-ро мебинад, ё ин қадам паёмро.
- D8 — **Файл ба паём бо `Media.messageId` пайваст аст**, мисли `postId`. Нест кардани паём файлро худаш мебарад. `setAvatar` ва `putFiles` файли паём ва овозро намегиранд, тозакунӣ онҳоро намебинад.
- D9 — **Нест кардани аккаунт.** `Media.ownerId` холӣ шуда метавонад. `deleteMe` соҳибро танҳо аз файлҳои паём мегирад, `Message.senderId` холӣ мешавад, сатри аъзо меравад. Сӯҳбати бе аъзо дар ҳамон transaction нест мешавад.
- D10 — **Овоз** роҳи худро дорад: `POST /api/media/voice`. Сервер намуд, кодек ва дарозии воқеиро бо Mediabunny аз худи файл мехонад ва ба сухани браузер бовар намекунад. Санҷида шуд: WebM, Ogg ва MP4 дар Node дуруст чен мешаванд. Mediabunny дар сайт аллакай ҳаст, ҳамон версия ба сервер илова мешавад. 60,4 сония ҳам 60 ҳисоб мешавад, мисли видео.
- D11 — **Сабт** бо `MediaRecorder`, аввал MP4 (AAC), агар браузер донад, баъд WebM ва Ogg: MP4-ро ҳар телефон пахш мекунад.
- D12 — **Пайвасти фаврӣ** мувофиқи [ADR-0005](../../docs/adr/0005-live-connection.md). Китобхонаи `ws` 8.23.4. Сайт баъди пайвасти нав ҳама рӯйхати кушодаро аз нав мегирад, пас чизе гум намешавад.
- D13 — **Кӣ хабар мегирад.** Радкунанда ҳеҷ чиз. Хабари хондан танҳо вақте меравад, ки хонанда дар `MAIN` бошад.
- D14 — **Паёми фиристоданашуда** дар cache-и сайт мемонад, то корбар «Аз нав» ё «Нест кардан»-ро пахш кунад. Баъди аз нав бор кардани саҳифа он гум мешавад.
- D15 — **Саҳифаи паёмҳо** васеътар аст ва қисми рости тавсияҳоро надорад, мисли Instagram. Ин дар `site-frame.tsx` танҳо барои `/messages` аст.
- D16 — **Як migration-и нав** бо ҳамаи тағйирот (ADR-0003). Он танҳо илова мекунад ва `ownerId`-ро ихтиёрӣ мегардонад, маълумоти мавҷуда мемонад.

## Contracts

```prisma
enum MediaKind { IMAGE VIDEO AUDIO }
enum MemberState { REQUEST MAIN DECLINED }
enum MessageKind { TEXT FILE POST }

model Conversation       { id, pairKey String? @unique, createdAt, members, messages }
model ConversationMember { conversationId, userId, state @default(REQUEST), wasWritten @default(false),
                           hiddenUpTo Int @default(0), readUpTo Int @default(0)   @@id([conversationId, userId]) }
model Message            { id, number Int @unique @default(autoincrement()), conversationId, senderId String? (SetNull),
                           kind, text String?, postId String? (SetNull), createdAt, file Media? }
model Media              { … ownerId String?, messageId String? @unique (Cascade) }
```

```ts
type Conversation = {
  id: string;
  person: UserCard | null;            // null = «Корбари нестшуда»
  isRequest: boolean;                 // дархост ба ман
  writing: 'OPEN' | 'WAIT' | 'GONE';  // WAIT: ҳадди AC19, GONE: аккаунт нест
  isUnread: boolean;
  last: MessageView | null;
  seenId: string | null;              // паёми охирини ман, ки дида шудааст
};
type MessageView = {
  id: string; number: number; isMine: boolean; createdAt: string; kind: 'TEXT' | 'FILE' | 'POST';
  text: string | null;
  file: { id: string; kind: MediaKind; url: string; width: number; height: number; durationSec: number | null } | null;
  post: { id: string; author: UserCard; caption: string; cover: { kind: MediaKind; url: string } | null } | null; // null = дастрас нест
};
```

```text
POST   /api/conversations                { userId }                     200 { conversation }   400 CANNOT_WRITE_SELF · 404
GET    /api/conversations?box=main|requests&before                      200 { items, nextCursor }
GET    /api/conversations/counts                                        200 { unread, requests }
GET    /api/conversations/:id                                           200 { conversation }   404
GET    /api/conversations/:id/messages?before                           200 { items, nextCursor }   20-тоӣ, 404
POST   /api/conversations/:id/messages   { id, text | mediaId | postId } 201 { message }
                                         400 · 403 WAIT_FOR_ACCEPT · 403 PERSON_GONE · 404
PUT    /api/conversations/:id/read       { number }                     204   404
POST   /api/conversations/:id/accept · /decline                         204   404
DELETE /api/messages/:id                                                204   403 · 404
POST   /api/media/voice                  файл                           201 { media }   413 · 415 · 400 TOO_LONG
POST   /api/live/ticket                                                 200 { ticket }
WS     /api/live   браузер: иҷозатнома · сервер: { type: 'ready' }, баъд { type: 'changed', conversationId }
Ҳама бе сессия                                                          401 UNAUTHENTICATED
```

Калидҳои cache: `['conversations', box]`, `['conversations', 'counts']`, `['conversation', id]`, `['messages', id]`, `['outbox', id]`.

Саҳифаҳо: `/messages`, `/messages/requests`, `/messages/[id]`.

## Files

Нав: `backend/src/modules/conversations/`, `backend/src/modules/live/`, `backend/src/modules/media/voice.ts`, як migration, `frontend/src/features/messages/`, `frontend/src/shared/ui/dialog.tsx`, `locales/*/messages.json`.
Умумӣ, ки иваз мешаванд: `schema.prisma`, `app.ts`, `server.ts`, `core/access.ts`, `side-menu.tsx`, `site-frame.tsx`, `next.config.ts`.

## Tasks

### Қадами 1: сӯҳбат, матн, дархостҳо
- [x] T1 — Ҷадвалҳо ва migration; маълумоти мавҷуда мемонад · AC: 013-AC1, 013-AC38 · files: backend/prisma/schema.prisma, backend/prisma/migrations/, backend/tests/database.test.ts
- [x] T2 — Кушодани сӯҳбат, навиштани матн, рӯйхати паёмҳо ва сӯҳбатҳо, ҳуқуқ · AC: 013-AC1, 013-AC2, 013-AC3, 013-AC4, 013-AC6, 013-AC7, 013-AC8, 013-AC29, 013-AC30 · files: backend/src/modules/conversations/, backend/src/app.ts, backend/tests/messages.test.ts
- [x] T3 — Дархост, ҳадди аккаунти пӯшида, қабул, рад, пайваст бо follow · AC: 013-AC16, 013-AC17, 013-AC18, 013-AC19, 013-AC20, 013-AC21 · files: backend/src/modules/conversations/, backend/src/modules/follows/follows.service.ts, backend/tests/message-requests.test.ts
- [x] T4 — Хондан ва шумораҳо, нест кардани паём, нест кардани аккаунт · AC: 013-AC5, 013-AC25, 013-AC26, 013-AC27, 013-AC28 · files: backend/src/modules/conversations/, backend/src/modules/users/users.service.ts, backend/tests/messages.test.ts
- [x] T5 — Экран: рӯйхат, дархостҳо, сӯҳбат, ҳолатҳо, ду намуди ҷойгирӣ · AC: 013-AC3, 013-AC4, 013-AC16, 013-AC17, 013-AC20, 013-AC31, 013-AC32, 013-AC34 · files: frontend/src/features/messages/, frontend/src/app/(site)/messages/, frontend/src/shell/site-frame.tsx, frontend/src/test/fake-server.ts
- [x] T6 — Экран: навиштан, «Аз нав», нест кардан, «Паём навиштан» дар профил ва ҷустуҷӯи одам, шумора дар меню · AC: 013-AC1, 013-AC5, 013-AC6, 013-AC7, 013-AC8, 013-AC19, 013-AC26, 013-AC27, 013-AC28 · files: frontend/src/features/messages/, frontend/src/features/profile/profile-page.tsx, frontend/src/shell/side-menu.tsx, frontend/src/shared/ui/dialog.tsx

### Қадами 2: фаврӣ
- [x] T7 — Пайваст дар сервер: иҷозатнома, хабар, қатъ баъди баромадан · AC: 013-AC22, 013-AC24, 013-AC37 · files: backend/src/modules/live/, backend/src/server.ts, backend/src/app.ts, backend/src/modules/auth/auth.routes.ts, backend/src/modules/users/me.routes.ts, backend/tests/live.test.ts
- [x] T8 — Пайваст дар сайт: барқароркунӣ, хондан дар экрани намоён, «Дида шуд» · AC: 013-AC22, 013-AC23, 013-AC25 · files: frontend/src/features/messages/, frontend/next.config.ts, frontend/server-address.ts, frontend/src/app/(site)/layout.tsx

### Қадами 3: пост
- [x] T9 — Сервер: пост дар паём, порча аз рӯи ҳуқуқи бинанда · AC: 013-AC13, 013-AC14 · files: backend/src/modules/conversations/, backend/tests/message-files.test.ts
- [x] T10 — Экран: интихоби мубодила, якчанд одам, нарасидагон, порчаи пост · AC: 013-AC13, 013-AC14, 013-AC36 · files: frontend/src/features/post/share-button.tsx, frontend/src/features/messages/

### Қадами 4: сурат ва видео
- [x] T11 — Сервер: файл дар паём, ҳуқуқи файл, тозакунӣ · AC: 013-AC9, 013-AC15, 013-AC38 · files: backend/src/core/access.ts, backend/src/modules/media/, backend/src/modules/posts/posts.service.ts, backend/src/modules/users/users.service.ts, backend/tests/message-files.test.ts
- [x] T12 — Экран: интихоб, хурд кардан, рафти фиристодан, нишон додан · AC: 013-AC9 · files: frontend/src/features/messages/

### Қадами 5: овоз
- [x] T13 — Сервер: қабул ва чен кардани овоз · AC: 013-AC35 · files: backend/src/modules/media/, backend/package.json, backend/tests/voice.test.ts
- [x] T14 — Экран: сабт, шунидан, бекор кардан, плеер, хатоҳои микрофон · AC: 013-AC10, 013-AC11, 013-AC12 · files: frontend/src/features/messages/

### Охир
- [x] T15 — Се забон, равшан ва торик, 360 px, роҳ дар браузер бо ду корбар; README ва evidence · AC: 013-AC22, 013-AC31, 013-AC32, 013-AC33, 013-AC34 · files: frontend/src/locales/, frontend/src/features/messages/, README.md, changes/013-messages/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 013-AC1 | T1, T2, T6 | test `[013-AC1] …`: ду дархости ҳамзамон як сӯҳбат; тугма дар профил |
| 013-AC2 | T2 | test `[013-AC2] …` |
| 013-AC3 | T2, T5 | test `[013-AC3] …` сервер ва экран |
| 013-AC4 | T2, T5 | test `[013-AC4] …`: 45 паём; роҳ дар браузер барои ҷойи варақзанӣ |
| 013-AC5 | T4, T6 | test `[013-AC5] …` |
| 013-AC6 | T2, T6 | test `[013-AC6] …` |
| 013-AC7 | T2, T6 | test `[013-AC7] …` |
| 013-AC8 | T2, T6 | test `[013-AC8] …`: такрори ҳамон `id` |
| 013-AC9 | T11, T12 | test `[013-AC9] …`; роҳ дар браузер бо сурат ва видео |
| 013-AC10 | T14 | test `[013-AC10] …` бо сабткунаки сохта; дастӣ бо микрофони воқеӣ |
| 013-AC11 | T14 | test `[013-AC11] …` |
| 013-AC12 | T14 | test `[013-AC12] …`; дастӣ |
| 013-AC13 | T9, T10 | test `[013-AC13] …` |
| 013-AC14 | T9, T10 | test `[013-AC14] …`: пӯшида, нестшуда, бинандаи дигар |
| 013-AC15 | T11 | test `[013-AC15] …` |
| 013-AC16 | T3, T5 | test `[013-AC16] …` |
| 013-AC17 | T3, T5 | test `[013-AC17] …`: қабул, ҷавоб, follow, дархости follow |
| 013-AC18 | T3 | test `[013-AC18] …` |
| 013-AC19 | T3, T6 | test `[013-AC19] …`: ду паёми ҳамзамон; баъди нест кардан |
| 013-AC20 | T3, T5 | test `[013-AC20] …`: ҷавобҳои фиристанда дар дархост ва дар рад баробаранд |
| 013-AC21 | T3 | test `[013-AC21] …` |
| 013-AC22 | T7, T8, T15 | test `[013-AC22] …`; вақт дар браузер бо ду корбар |
| 013-AC23 | T8 | test `[013-AC23] …` |
| 013-AC24 | T7 | test `[013-AC24] …`: дуюмбора, баъди 60 сония, `Origin`-и бегона |
| 013-AC25 | T4, T8 | test `[013-AC25] …` |
| 013-AC26 | T4, T6 | test `[013-AC26] …` |
| 013-AC27 | T4, T6 | test `[013-AC27] …` |
| 013-AC28 | T4, T6 | test `[013-AC28] …` |
| 013-AC29 | T2 | test `[013-AC29] …` |
| 013-AC30 | T2 | test `[013-AC30] …` |
| 013-AC31 | T5, T15 | test `[013-AC31] …`; роҳ дар браузер |
| 013-AC32 | T5, T15 | роҳ дар браузер, 1280 ва 360 px |
| 013-AC33 | T15 | test `[013-AC33] …` се забон; роҳ дар браузер, 360 px, торик |
| 013-AC34 | T5, T15 | test `[013-AC34] …`; роҳ дар браузер |
| 013-AC35 | T13 | test `[013-AC35] …`: 60 ва 61 сония, намуди бегона, ҳаҷм |
| 013-AC36 | T10 | test `[013-AC36] …` |
| 013-AC37 | T7 | test `[013-AC37] …` |
| 013-AC38 | T1, T4, T11 | test `[013-AC38] …` |

## Risks

- WebSocket дар Render танҳо баъди нашр санҷида мешавад. Агар накушояд, паёмҳо кор мекунанд, вале нав баъди бозгашт ба саҳифа мебароянд.
- Stories (012) низ migration ва `schema.prisma`-ро иваз мекунад. Муҳаммадалӣ бояд баъди merge-и 013 аз `main` нав кунад ва migration-и худро баъд созад.
- Тугмаи мубодила интихоб мекушояд, пас тестҳои 005-AC15 ва 005-AC28 каме иваз мешаванд. Нусхаи линк мемонад.
- Браузере, ки MP4 сабт намекунад, WebM ё Ogg медиҳад, ва телефонҳои кӯҳнаи Apple шояд онро пахш накунанд.
- Микрофон танҳо дар `localhost` ва `https` кор мекунад.
- Базаи ройгон 1 ГБ аст: ҳар видео дар паём то 15 МБ мегирад.
- Вақт: агар то имтиҳон ҳама нарасад, қадамҳои 1–3 аллакай сайти коркунандаанд. Овоз охирин аст.

## Log
- 2026-12-25 — сохта шуд.
- 2026-12-25 — T5, T6: тестҳо баъди код навишта шуданд (на пеш аз он); бо 7 хатои қасдӣ санҷида шуданд, ҳамаро гирифтанд. Тестҳои 024-AC7, 024-AC11 ва 025-AC2 ба саҳифаи нав мувофиқ шуданд.
- 2026-12-25 — T15: дар браузер панҷ камбуд ёфт ва ислоҳ шуд: паёмҳои кӯҳна ҳангоми варақзанӣ бор намешуданд; баъди фиристодан экран ба паёми нав намегузашт; хатои файли пешина мемонд; дар телефон саҳифа 9 px баландтар аз экран буд; чорчӯбаи майдони матн. Ду тест илова ё васеъ шуд, commit-и алоҳидаи сурх надоранд.
- 2026-12-25 — якҷоякунӣ бо `main` (stories, reels): миграция акнун `20261225150000_messages`, баъди `20261225120000_stories`; story файли паёмро намегирад ва баръакс. Тести 024-AC11 гирифта шуд: дигар ягон тугмаи ғайрифаъол намондааст.
