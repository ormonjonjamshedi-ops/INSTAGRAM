---
status: draft
change: "018"
spec: changes/018-live/spec.md
created: 2026-12-25
---

# 018 — План: пахши зинда

## Approach

Модули `lives` рӯйхати пахшҳоро дар хотира нигоҳ медорад. Дархостҳо бо POST-и оддӣ меоянд, ҷавоби фаврӣ бо пайвасти мавҷудаи WebSocket (`live.hub.ts`) меравад. Видео бо `RTCPeerConnection`: соҳиб барои ҳар тамошобин як пайвасти алоҳида мекушояд.

Аввал танҳо видео санҷида мешавад (T1). **Агар он дар ду шабакаи гуногун кор накунад, меистем ва ба Ормон менависем.**

## Decisions

- D1 — **Як таб.** Ҳоло hub танҳо корбар ва браузерро мешиносад, на табро. Барои ҳамин сервер ба ҳар пайваст рақами тасодуфии `lineId` медиҳад ва онро дар паёми `ready` мефиристад; браузер онро интихоб намекунад. Таб ҳангоми сар кардан ё даромадан `lineId`-и худро медиҳад, сервер месанҷад, ки он аз ҳамон сессия аст.
- D2 — **Дил задан (`here`).** Соҳиб ва тамошобин ҳар 10 сония `PUT …/here` бо `lineId`-и ҳозира мефиристанд. Ин чор масъаларо ҳал мекунад: соҳиби гумшуда (30 сония), тамошобини рафта, пайвасти аз навбаргашта бо `lineId`-и нав, ва санҷиши такрории ҳуқуқ.
- D3 — **Сигнал.** Тамошобин медарояд → соҳиб `joined` мегирад ва `offer` мефиристад → тамошобин `answer` → ҳарду ICE candidate-ҳо. Candidate-ҳое, ки пеш аз тавсиф мерасанд, нигоҳ дошта мешаванд, чунки POST-ҳо бетартиб расида метавонанд. Ҳаҷми як сигнал то 20 КБ.
- D4 — **Суроғаи тарафҳо.** Ба ҳар иштирокчӣ рақами тасодуфии `peerId` дода мешавад, соҳиб `host` аст. Тамошобин танҳо ба `host` сигнал мефиристад, соҳиб танҳо ба тамошобинони худ.
- D5 — **Ҳуқуқ** бо `canViewContent` дар ҳар дархост. Ҷавоби пинҳон, нестбуда ва тамомшуда якхела: `404 NOT_FOUND`.
- D6 — **Коммент ва дил** рост бо пайваст мераванд ва нигоҳ дошта намешаванд. Барои ин ADR-0006 лозим аст, чунки ADR-0005 танҳо «чизе нав шуд»-ро иҷозат медиҳад. Ҳад: на зиёда аз 2 коммент ва 5 дил дар як сония аз як кас `[ASSUMPTION]`.
- D7 — **Сифат.** То 720p, ва барои ҳар тамошобин то 600 кбит/с, яъне барои 5 нафар тақрибан 3 Мбит/с интернети боркунӣ `[ASSUMPTION]`.
- D8 — **STUN** `stun:stun.l.google.com:19302`, ройгон, бе калид `[ASSUMPTION]`. TURN нест.
- D9 — **Қатори stories.** Ҳангоми сар ва тамом шудан сервер ба обуначиёни пайваст `{ type: 'lives' }` мефиристад, ва сайт рӯйхатро бо `GET /api/lives` аз нав мегирад.
- D10 — Китобхонаи нав ва migration лозим нестанд: WebRTC дар худи браузер аст, пахшҳо дар хотираи сервер.
- D11 — **Огоҳии IP** пеш аз `getUserMedia`-и пахш ва пеш аз `POST …/viewers` мебарояд, ҳар дафъа `[ASSUMPTION]`. То розигӣ `RTCPeerConnection` сохта намешавад.
- D12 — **Паёмҳо.** Дар `live.hub.ts`, `live.server.ts` ва `messages/live.ts` танҳо илова мешавад: майдони `lineId` дар `ready`, фиристодан ба як таб ва хабарҳои `live`, `lives`. Ин як commit-и алоҳида аст (T0), ва тестҳои 013 бе тағйир мегузаранд.

## Contracts

```text
POST   /api/lives               { lineId }            201 { live }     409 ALREADY_LIVE
GET    /api/lives                                     200 { items: LiveCard[] }       танҳо обунаҳои ман
GET    /api/lives/:id                                 200 { live }     404
DELETE /api/lives/:id                                 204              404, агар соҳиб набошам
POST   /api/lives/:id/viewers   { lineId }            201 { peerId }   404 · 409 LIVE_FULL
DELETE /api/lives/:id/viewers/:peerId                 204
PUT    /api/lives/:id/here      { peerId, lineId }    204              404
POST   /api/lives/:id/signals   { from, to, data }    204              404
POST   /api/lives/:id/comments  { peerId, text }      204              400 · 404 · 429
POST   /api/lives/:id/hearts    { peerId }            204              404 · 429
Ҳама бе сессия                                        401
```

```ts
// бо пайвасти мавҷуда, танҳо ба иштирокчиёни ҳамин пахш
type LiveSignal =
  | { type: 'lives' }                                                   // ба обуначиён
  | { type: 'live'; liveId: string; event:
      | { kind: 'joined' | 'left'; peerId: string }                     // танҳо ба соҳиб
      | { kind: 'signal'; from: string; data: unknown }                 // танҳо ба як таб
      | { kind: 'viewers'; count: number }
      | { kind: 'comment'; id: string; author: UserCard; text: string }
      | { kind: 'heart' } | { kind: 'ended' } };
```

## Files

- **Нав, сервер:** `backend/src/modules/lives/lives.routes.ts`, `lives.schema.ts`, `lives.service.ts`, `lives.store.ts`; `backend/tests/lives.test.ts`.
- **Нав, сайт:** `frontend/src/features/lives/` (`api.ts`, `host-page.tsx`, `watch-page.tsx`, `host-peers.ts`, `watch-peer.ts`, `use-camera.ts`, `live-chat.tsx`, `live-hearts.tsx`, `live-badge.tsx`, тестҳо), `frontend/src/app/(site)/live/page.tsx`, `frontend/src/app/(site)/live/[id]/page.tsx`, `frontend/src/test/webrtc.ts`, `frontend/src/locales/{tg,ru,en}/lives.json`.
- **Нав, ҳуҷҷат:** `docs/adr/0006-live-video.md`, `tz/changes/CR-019.md`.
- **Тағйир, розигии Ормон:** `backend/src/modules/live/live.hub.ts`, `live.server.ts` (`lineId`, фиристодан ба як таб), `frontend/src/features/messages/live.ts` (`lineId` ва хабарҳои нав), `backend/src/app.ts`, `README.md`.
- **Тағйир, розигии Муҳаммадалӣ:** `frontend/src/features/stories/story-row.tsx`, `frontend/src/features/create/create-page.tsx`.

## Tasks

- [ ] T0 — Рақами пайваст ва фиристодан ба як таб, **commit-и алоҳида** · AC: 018-AC12 · files: backend/src/modules/live/live.hub.ts, backend/src/modules/live/live.server.ts, frontend/src/features/messages/live.ts, backend/tests/lives.test.ts
- [ ] T1 — **Санҷиши хурд:** огоҳӣ, як соҳиб, як тамошобин, танҳо видео ва овоз · AC: 018-AC1, 018-AC11, 018-AC20 · files: backend/src/modules/lives/*, backend/src/app.ts, backend/tests/lives.test.ts, frontend/src/features/lives/{api.ts,host-page.tsx,watch-page.tsx,host-peers.ts,watch-peer.ts,use-camera.ts}, frontend/src/app/(site)/live/*
- [ ] **ИСТ** — санҷиш бо ду телефон, Wi-Fi ва интернети мобилӣ. Агар накушояд, ба Ормон менависем ва T2-ро сар намекунем.
- [ ] T2 — Ҳуқуқ, тамом кардан, гум шудан, то 5 тамошобин · AC: 018-AC2, 018-AC3, 018-AC4, 018-AC5, 018-AC7, 018-AC8, 018-AC9, 018-AC10, 018-AC13, 018-AC14
- [ ] T3 — LIVE дар қатори stories ва тугма дар «Сохтан» · AC: 018-AC6
- [ ] T4 — Шумораи тамошобин, баъд комментҳо, баъд дилҳо · AC: 018-AC15, 018-AC16, 018-AC17
- [ ] T5 — Матнҳои хато, се забон, 360 px, равшан ва торик · AC: 018-AC18, 018-AC19
- [ ] T6 — Санҷиши дастӣ, далелҳо, README, матни PR · ҳамаи AC

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 018-AC1 | T1 | тест сайт `[018-AC1] nothing is sent before "start"`; даст |
| 018-AC2 | T2 | тест сервер `[018-AC2] a second broadcast is refused` |
| 018-AC3 | T2 | тест сервер ва сайт `[018-AC3] only the owner ends it, everybody is told` |
| 018-AC4 | T2 | тест сервер `[018-AC4] 30 seconds without the owner end it` |
| 018-AC5 | T2 | тест сайт `[018-AC5] the camera and the microphone are stopped`; даст: чароғи камера |
| 018-AC6 | T3 | тест сервер ва сайт `[018-AC6] LIVE comes and goes without a reload` |
| 018-AC7 | T2 | тест сервер `[018-AC7] hidden, missing and ended give one answer`, барои ҳар суроға |
| 018-AC8 | T2 | тест сервер `[018-AC8] a viewer who lost the right is put out` |
| 018-AC9 | T2 | тест сервер `[018-AC9] the sixth viewer is refused`, бо дархостҳои ҳамзамон |
| 018-AC10 | T2 | тест сервер `[018-AC10] a guest gets 401 everywhere` |
| 018-AC11 | T1 | даст: ду телефон, ду шабака |
| 018-AC12 | T0 | тест сервер `[018-AC12] a signal goes to one tab only` |
| 018-AC13 | T2 | тест сервер ва сайт `[018-AC13] a new line continues the broadcast` |
| 018-AC14 | T2 | тест сайт `[018-AC14] a blocked sound shows the button` |
| 018-AC15 | T4 | тест сервер ва сайт `[018-AC15] everybody sees the number of viewers` |
| 018-AC16 | T4 | тест сервер ва сайт `[018-AC16] a comment reaches only this broadcast` |
| 018-AC17 | T4 | тест сервер ва сайт `[018-AC17] a heart reaches everybody` |
| 018-AC18 | T5 | тест сайт `[018-AC18]`, барои ҳар ҳолат |
| 018-AC19 | T5 | `locales.test.ts`; браузер |
| 018-AC20 | T1 | тест сайт `[018-AC20] no connection before the person agrees`, барои соҳиб ва тамошобин |

Must NOT: `backend/prisma` нисбат ба `main` фарқ надорад; ҳамаи тестҳои `[012-…]` ва `[013-…]` бе тағйир мегузаранд; тест `[018-AC12]` месанҷад, ки рақами бегона ё сохтаи пайваст рад мешавад; `frontend/src/shell/menu.ts` тағйир наёфтааст.

## Risks

- **Шабакаи мобилӣ бе TURN.** Хатари асосӣ. T1 онро пеш аз ҳама корҳои дигар нишон медиҳад.
- **Паёмҳо.** `live.hub.ts` ва `live.ts` барои паёмҳо кор мекунанд. Тағйир танҳо илова аст, ва тестҳои 013 пеш аз ҳар push иҷро мешаванд.
- **Имтиҳон 26 декабр аст.** Шоха ба `main` танҳо баъди тайёр шудани ҳама чиз ва баъди 016 ва 017 меравад, пас сайти ҳозира дар хатар нест. **Агар 018 то имтиҳон ба `main` нарасад, онро дар сайти воқеӣ нишон додан мумкин нест.**

## Log
- 2026-12-25 — сохта шуд. Тасдиқ нашудааст.
- 2026-12-25 — се шарти Ормон барои файлҳои пайваст дохил шуданд (D1, D12, T0).
- 2026-12-25 — Амрулло тасдиқ кард («утверждаю»), тасдиқи Ормон интизор аст. Муҳаммадалӣ розӣ шуд: `story-row.tsx` аз `main`-и нав (PR #17) гирифта мешавад.
