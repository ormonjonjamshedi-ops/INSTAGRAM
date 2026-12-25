---
status: approved
change: "032"
spec: changes/032-calls/spec.md
created: 2026-12-26
---

# 032 — План: зангҳо бо LiveKit

## Approach

Овоз ва видеоро LiveKit Cloud мебарад, мисли 018. Сервери мо рӯйхати зангҳоро дар хотира нигоҳ медорад, ҳуқуқро месанҷад, токен медиҳад ва ба аъзоён тавассути WebSocket-и мавҷуда сигнал мефиристад. Сайт баъди сигнал `GET /api/calls`-ро мепурсад, мисли паёмҳо (ADR-0005).

Аввал T1 сохта мешавад: ду браузер ҳамдигарро мебинанд ва мешунаванд. **Агар он бо калидҳои ҳақиқӣ кор накунад, меистем.**

## Decisions

- D1 — **Китобхонаҳо ва калидҳо айнан мисли 018:** `livekit-server-sdk` 2.21.0, `livekit-client` 2.26.3, `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`. `config.ts` ҳамон матни 018-ро мегирад, то ҳангоми якҷояшавии 018 бархӯрд хурд бошад. Коди шохаи 018 дигар гирифта намешавад.
- D2 — **Занг дар хотира** (`calls.store.ts`): ID, сӯҳбат, навъ, зангзананда, вақти оғоз, иштирокчиён, радкардагон. Як сӯҳбат як занг дорад; пахши дуюм ба занги мавҷуда медарояд. Бозоғози сервер зангҳоро тамом мекунад.
- D3 — **Ҳуқуқ** аз ҳамон ҷо, ки паёмҳо мегиранд: `openTalks`, `writingOf`, `notBlocked`. Дар сӯҳбати ду нафар ҳарду бояд `MAIN` бошанд. Қоидаи нав дар модули зангҳо нест, ғайр аз «бо ҳеҷ иштирокчӣ блок набошад».
- D4 — **Сигнал.** Ба `live.hub.ts` танҳо `tellCall(conversationId, userIds)` илова мешавад: `{ type: 'call', conversationId }`. Ҷавоби `GET /api/calls` барои ҳар корбар алоҳида аст.
- D5 — **Токен** барои як занг ва 60 сония, танҳо `camera` ва `microphone`, `canPublishData: false`. Рақами иштирокчӣ тасодуфист, ном ва суратро сервери мо медиҳад.
- D6 — **Ҷойи 10 нафар** пеш аз додани токен дар хотира банд мешавад ва 60 сония интизор мешавад. Хона дар LiveKit `maxParticipants: 10` дорад.
- D7 — **Даври 10-сония** барои ҳар занг: рӯйхати ҳақиқиро аз LiveKit мегирад, гумшударо баъди 30 сония баромада ҳисоб мекунад, ҳуқуқ ва сессияи ҳар касро аз нав месанҷад ва бегонаро бо бекор кардани токен мебарорад.
- D8 — **Беҷавоб:** таймери 30 сония аз оғоз. «Ҷавоб» даромадани нафари дуюм аст.
- D9 — **Сатри занг** паёми `EVENT` аст: `CALL` бо `durationSec`, ё `MISSED`. Он мисли хабарҳои гурӯҳ кор мекунад, вале дар сӯҳбати ду нафар ҳам меистад.
- D10 — **Хонаҳои кӯҳна.** Ном бо `call-` ва домени сайт сар мешавад, пас тозакунии 018 ба он намерасад. Ҳангоми оғоз сервер зангҳои кӯҳнаи худро нест мекунад.
- D11 — **Экран.** `CallCenter` дар layout меистад: равзанаи занги омада ва занги рафтаистода аз болои ҳамаи саҳифаҳо, пас гузаштан ба саҳифаи дигар зангро намеканад. Садои занг бо Web Audio сохта мешавад, файл лозим нест.
- D12 — **Тестҳо** бе интернет: LiveKit дар паси интерфейси хурди `CallRooms` меистад.
- D13 — **ADR-0007:** занг аз ҳамон LiveKit-и ADR-0006, занг дар хотираи як сервер.

## Contracts

```prisma
enum GroupEvent { …, CALL, MISSED }
model Message { durationSec Int? }   // танҳо барои CALL
```

```text
GET    /api/calls                       200 { enabled, items: CallView[] }
POST   /api/conversations/:id/call      { kind: 'VOICE' | 'VIDEO' }  201 { call, url, token }
                                        403 NOT_ACCEPTED · 404 · 409 IN_CALL | PERSON_BUSY | CALL_FULL · 503 CALLS_UNAVAILABLE
POST   /api/calls/:id/join              200 { call, url, token }     404 · 409 IN_CALL | CALL_FULL · 503
POST   /api/calls/:id/decline           204                          404
DELETE /api/calls/:id/me                204   (такрораш хато нест)

CallView = { id, conversationId, kind, title, photoUrl, isRinging, isIn, startedAt,
             people: (UserCard & { identity })[] }
```

## Files

- **Нав, сервер:** `backend/src/modules/calls/{calls.routes,calls.schema,calls.service,calls.store,call-rooms}.ts`, як migration, `backend/tests/calls.test.ts`.
- **Нав, сайт:** `frontend/src/features/calls/` (`api.ts`, `call-center.tsx`, `incoming-call.tsx`, `call-window.tsx`, `call-buttons.tsx`, `use-room.ts`, `ring.ts`, тестҳо), `frontend/src/locales/{tg,ru,en}/calls.json`, `frontend/src/test/fake-call-room.ts`.
- **Тағйир:** `backend/src/{app,server}.ts`, `core/config.ts`, `live.hub.ts`, `messages.service.ts` (`durationSec`), `schema.prisma`; `frontend/src/app/(site)/layout.tsx`, `messages/{live.ts,chat-page.tsx,event-line.tsx,api.ts}`, `package.json`-ҳо, `package-lock.json`, `README.md`.
- **Ҳуҷҷат:** `docs/adr/0007-calls.md`.

## Tasks

- [ ] T1 — Танзимҳо, хона ва токен, саҳифаи оддии занг байни ду нафар · AC: 032-AC1, 032-AC2, 032-AC12, 032-AC15 · files: backend/src/core/config.ts, backend/src/modules/calls/, frontend/src/features/calls/
- [x] T2 — Сервер: сар кардан, занг омадан, қабул, рад, 10 нафар, банд, 30 сония, сатрҳо · AC: 032-AC3, 032-AC4, 032-AC5, 032-AC6, 032-AC7, 032-AC8, 032-AC9, 032-AC10 · files: backend/src/modules/calls/, backend/prisma/, backend/tests/calls.test.ts
- [x] T3 — Даври 10-сония: гумшуда, блок, манъ, хориҷ, хонаҳои кӯҳна · AC: 032-AC11, 032-AC14 · files: backend/src/modules/calls/, backend/tests/calls.test.ts
- [x] T4 — Сайт: занги омада, садо, тугмаҳо, «Даромадан», сатрҳо · AC: 032-AC3, 032-AC4, 032-AC5, 032-AC6, 032-AC8, 032-AC9, 032-AC10, 032-AC15 · files: frontend/src/features/calls/, frontend/src/features/messages/
- [x] T5 — Равзанаи занг: 1 то 10 нафар, микрофон, камера, хатоҳо · AC: 032-AC2, 032-AC7, 032-AC13, 032-AC14, 032-AC16 · files: frontend/src/features/calls/
- [ ] T6 — Роҳ дар браузер бо LiveKit-и ҳақиқӣ, README, ADR, evidence · AC: 032-AC1, 032-AC2, 032-AC4, 032-AC13, 032-AC16 · files: README.md, docs/adr/0007-calls.md, changes/032-calls/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 032-AC1 | T1, T6 | тест `[032-AC1] …`; даст: ду браузер |
| 032-AC2 | T1, T5, T6 | тест `[032-AC2] …`; даст: овоз ва видео |
| 032-AC3 | T2, T4 | тест `[032-AC3] …`: дархост, бегона, нестшуда |
| 032-AC4 | T2, T4, T6 | тест `[032-AC4] …` бо WebSocket-и воқеӣ; даст |
| 032-AC5 | T2, T4 | тест `[032-AC5] …`: ду таб, рад дар ҷуфт ва дар гурӯҳ |
| 032-AC6 | T2, T4 | тест `[032-AC6] …` |
| 032-AC7 | T2, T5 | тест `[032-AC7] …`: ду дархости ҳамзамон барои ҷойи даҳум |
| 032-AC8 | T2, T4 | тест `[032-AC8] …`: давомнокӣ, ҷуфт ва гурӯҳ |
| 032-AC9 | T2, T4 | тест `[032-AC9] …` бо соати сохта |
| 032-AC10 | T2, T4 | тест `[032-AC10] …` |
| 032-AC11 | T3 | тест `[032-AC11] …`: блок, манъ, хориҷ, баромадан, токени кӯҳна |
| 032-AC12 | T1 | тест `[032-AC12] …`: токени кушода, калид дар ҷавоб нест |
| 032-AC13 | T5, T6 | тест `[032-AC13] …`; даст: чароғи камера |
| 032-AC14 | T3, T5 | тест `[032-AC14] …`, барои ҳар хато |
| 032-AC15 | T1, T4 | тест `[032-AC15] …` |
| 032-AC16 | T5, T6 | тест `[032-AC16] …`; браузер бо 1, 2 ва 10 нафар |

Must NOT: ҳамаи тестҳои `[013-…]`, `[029-…]` ва `[031-…]` мегузаранд; ҷустуҷӯи `LIVEKIT_API_SECRET` дар `frontend/` холӣ аст; баъди build `livekit-client` дар файлҳои саҳифаи сӯҳбат нест.

## Risks

- **Калидҳо.** Дар `backend/.env`-и ин компютер ҳоло калидҳои LiveKit нестанд. Код ва тестҳо бе онҳо навишта мешаванд, вале T1-и ҳақиқӣ ва T6 бе онҳо тасдиқ намешаванд, ва зангҳо то он ба `main` намераванд.
- **Вақт.** Намоиш имрӯз соати 18:00 аст. Тавсия: баъди 16:00 merge нест.
- **Ҳади ройгон:** 5 000 дақиқаи иштирокчӣ дар як моҳ, якҷоя бо 018 (ADR-0006). Занги 10 нафар дар 10 дақиқа 100 дақиқа мегирад.
- **Соати компютер.** Агар он якчанд дақиқа хато бошад, LiveKit токенро рад мекунад. Амрулло ҳаминро дида буд.
- **Хоби Render.** WebSocket ва дархостҳо серверро дар рафти занг бедор нигоҳ медоранд: равзана ҳар 60 сония `GET /api/calls` мефиристад.
- **018** ҳамон `config.ts`, `app.ts` ва `package.json`-ро тағйир медиҳад. Кӣ дуюм merge шавад, `main`-ро ба шохааш мегирад.

## Log
- 2026-12-26 — сохта шуд.
- 2026-12-26 — Ормон тасдиқ кард («approve»), бо ҳамаи пешниҳодҳои `[ASSUMPTION]`.
