---
status: approved
change: "031"
spec: changes/031-group-chat/spec.md
created: 2026-12-26
---

# 031 — План: сӯҳбати гурӯҳӣ

## Approach

База аз аввал барои гурӯҳ омода буд: `pairKey` дар гурӯҳ холӣ аст, ва ҳар аъзо сатри худро дорад. Мо ба он ном, сурат ва тартиби аъзоёнро илова мекунем. Коди паёмҳо ҳоло дар ҳама ҷо «ман ва дигарӣ» мегӯяд; он «ман ва дигарон» мешавад, ва қоидаи ду нафар (дархост, WAIT, «хонда шуд») танҳо барои ҷуфт мемонад. Файл, реаксия, овоз ва пайвасти фаврӣ ҳамон роҳи мавҷударо истифода мебаранд.

## Decisions

- D1 — **Админ сутуни алоҳида надорад.** Админ аъзоест, ки `seat`-и хурдтарин дорад. Созанда аввал навишта мешавад, баъди рафтанаш навбатӣ худкор админ аст. Ҳамин қоида барои нест кардани аккаунт ҳам кор мекунад, бе коди иловагӣ.
- D2 — **Аъзои нав** `hiddenUpTo` = рақами паёми охирин мегирад. Ин сутун аллакай барои паём, файл ва рӯйхат кор мекунад. Баромадан ва хориҷ кардан сатри аъзоро нест мекунад, пас ҳама роҳҳо 404 медиҳанд.
- D3 — **Блок.** `openTalks` танҳо сӯҳбати ҷуфтро пинҳон мекунад. Барои гурӯҳ шарт ба худи паём меравад: `visibleTo` паёмҳоеро, ки нависанда ё одами дар хабар зикршуда бо ман блок аст, намедиҳад. Ҳамон шарт дар SQL-и рӯйхат, шумора ва `canViewMessage` меистад. Реаксия ва рӯйхати аъзоён ҳам аз ҳамин филтр мегузаранд.
- D4 — **Сатрҳои хабар** паёми навъи `EVENT` мебошанд: `event`, `senderId` (кӣ), `targetId` (киро), `text` (номи нав). Аз ин рӯ гурӯҳи нав фавран дар рӯйхат мебарояд. Ба онҳо реаксия мондан ва онҳоро нест кардан мумкин нест.
- D5 — **`ConversationView`** майдони `group: { name, photoUrl, memberCount, isAdmin } | null` мегирад. Дар гурӯҳ `person` ва `seenId` `null`, `writing` `OPEN` аст. `MessageView` майдони `sender` мегирад.
- D6 — **Як навбат.** Ҳар тағйири аъзоён зери ҳамон қулфи `Conversation … FOR UPDATE` меравад, ки паёмҳо доранд: ду иловаи ҳамзамон аз 32 намегузарад, хориҷшуда баъди хориҷ шудан паём намефиристад.
- D7 — **Сурат** `Conversation.photoId` аст. Файл бояд озод ва аз они худи корбар бошад. `findFile` онро ба аъзоён медиҳад, `media.cleaner` онро озод намешуморад, ва ҳангоми нест шудани аккаунти гузоранда сурат мемонад.
- D8 — **`id`-и гурӯҳро сайт месозад,** мисли паём: дархости такрорӣ ҳамон гурӯҳро бармегардонад.
- D9 — **Экран.** `NewChat` тугмаи «Гурӯҳ» мегирад. Интихоби якчанд одам `FindPeople`-и мавҷударо истифода мебарад. Маълумоти гурӯҳ дар `Dialog` аст, саҳифаи нав нест.

## Contracts

```prisma
model Conversation {        // сутунҳои нав
  isGroup Boolean @default(false)
  name    String?
  photoId String? @unique   // → Media, onDelete: SetNull
}
model ConversationMember {
  seat Int @default(autoincrement()) // хурдтарин = админ
}
enum MessageKind { …, EVENT }
enum GroupEvent { CREATED ADDED REMOVED LEFT NAMED PHOTO }
model Message {
  event    GroupEvent?
  targetId String?          // → User, onDelete: SetNull
}
```

```text
POST   /api/conversations/groups        { id, name, userIds, mediaId? }  201 { conversation }
                                        400 VALIDATION_ERROR · 404 (одам нест ё блок) · 409 GROUP_FULL
PATCH  /api/conversations/:id/group     { name?, mediaId? | null }       200 { conversation }
GET    /api/conversations/:id/members   200 { items: (UserCard & { isAdmin })[] }
POST   /api/conversations/:id/members   { userIds }                      204   404 · 409 GROUP_FULL
DELETE /api/conversations/:id/members/:userId                            204   403 FORBIDDEN · 404
                                        (id-и худам = баромадан)
Ҳама барои ғайриаъзо ва барои сӯҳбати ду нафар: 404
```

## Files

- **Нав:** `backend/src/modules/conversations/groups.service.ts`, як migration, `backend/tests/groups.test.ts`, `frontend/src/features/messages/{new-group,group-window,event-line,groups.test}.tsx`.
- **Тағйир дар сервер:** `schema.prisma`, `core/access.ts`, `conversations.{routes,schema,service}.ts`, `members.ts`, `messages.service.ts`, `reactions.service.ts`, `media.service.ts`, `media.cleaner.ts`, `users.service.ts`, ҷойҳое, ки файли озодро месанҷанд.
- **Тағйир дар сайт:** `messages/{api,chat-list,chat-page,new-chat,message-list,message-bubble,use-snippet}`, `locales/{tg,ru,en}/messages.json`.

## Tasks

### Қадами 1: сервер
- [x] T1 — Сутунҳо ва навъи хабар; сӯҳбатҳои мавҷуда мемонанд · AC: 031-AC1, 031-AC8 · files: backend/prisma/, backend/tests/database.test.ts
- [x] T2 — Паёмҳо аз «дигарӣ» ба «дигарон», номи нависанда, блок дар гурӯҳ · AC: 031-AC4, 031-AC9, 031-AC10, 031-AC11, 031-AC13 · files: backend/src/core/access.ts, backend/src/modules/conversations/, backend/tests/groups.test.ts
- [x] T3 — Сохтан, илова, хориҷ, баромадан, ном ва сурат, хабарҳо, нест кардани аккаунт · AC: 031-AC1, 031-AC2, 031-AC3, 031-AC5, 031-AC6, 031-AC7, 031-AC8, 031-AC12, 031-AC15 · files: backend/src/modules/conversations/, backend/src/modules/media/, backend/src/modules/users/users.service.ts, backend/tests/groups.test.ts

### Қадами 2: сайт
- [x] T4 — «Гурӯҳи нав» ва гурӯҳ дар рӯйхат · AC: 031-AC1, 031-AC2, 031-AC3, 031-AC15 · files: frontend/src/features/messages/, frontend/src/locales/
- [x] T5 — Сӯҳбат: нависанда, хабарҳо, бе «хонда шуд»; равзанаи гурӯҳ · AC: 031-AC5, 031-AC6, 031-AC7, 031-AC11, 031-AC12, 031-AC13, 031-AC14 · files: frontend/src/features/messages/, frontend/src/locales/

### Охир
- [ ] T6 — Роҳ дар браузер бо се корбар, се забон, равшан ва торик, 360 px; README ва evidence · AC: 031-AC1, 031-AC6, 031-AC10, 031-AC11, 031-AC14, 031-AC16 · files: README.md, changes/031-group-chat/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 031-AC1 | T1, T3, T4, T6 | тест `[031-AC1] …` сервер ва сайт; браузер |
| 031-AC2 | T3, T4 | тест `[031-AC2] …`: ном, ду одам, 33-юм нафар, ду иловаи ҳамзамон |
| 031-AC3 | T3, T4 | тест `[031-AC3] …`: бегона фавран аъзо; блок аз ҳарду тараф |
| 031-AC4 | T2 | тест `[031-AC4] …`: рӯйхат ва линки рости файл; аз нав илова шудан |
| 031-AC5 | T3, T5 | тест `[031-AC5] …` |
| 031-AC6 | T3, T5, T6 | тест `[031-AC6] …`: ғайриадмин, файл баъди хориҷ; браузер |
| 031-AC7 | T3, T5 | тест `[031-AC7] …` |
| 031-AC8 | T1, T3 | тест `[031-AC8] …`: баромадан, нест кардани аккаунт, аъзои охирин |
| 031-AC9 | T2 | тест `[031-AC9] …`: ҳар дархост барои бегона |
| 031-AC10 | T2, T6 | тест `[031-AC10] …`: паём, файл, реаксия, рӯйхат, шумора, бекор кардан; браузер |
| 031-AC11 | T2, T5, T6 | тест `[031-AC11] …`: ҳамаи намудҳо; браузер бо ду равзана |
| 031-AC12 | T3, T5 | тест `[031-AC12] …`: ҳар хабар; реаксия ва нест кардан рад мешавад |
| 031-AC13 | T2, T5 | тест `[031-AC13] …` |
| 031-AC14 | T5, T6 | тест `[031-AC14] …`; браузер |
| 031-AC15 | T3, T4 | тест `[031-AC15] …`: дархости такрорӣ як гурӯҳ |
| 031-AC16 | T6 | санҷиши забонҳо; браузер 360 px ва 1280 px |

Must NOT: ҳамаи тестҳои `[013-…]`, `[017-…]` ва `[029-…]` бе тағйири маънояшон мегузаранд; тести калидҳои рӯйхати аъзоён.

## Risks

- **Вақт.** Намоиш имрӯз соати 18:00 аст. Танҳо баъди гузаштани ҳамаи тестҳо ва браузер ба `main` меравад. Тавсия: баъди 16:00 чизи нав merge намешавад.
- **Сӯҳбати ду нафар** ҳамон кодро истифода мебарад, хато дар ин ҷо паёмҳои мавҷударо вайрон мекунад. Барои ҳамин T2 аввал тестҳои мавҷударо мегузаронад.
- **Vercel пеш аз Render нав мешавад.** То Manual Deploy сайти нав бо сервери кӯҳна кор мекунад: сӯҳбати бе майдони `group` ҳамчун ҷуфт нишон дода мешавад, сохтани гурӯҳ хатои фаҳмо медиҳад.
- **Migration.** Он бояд баъди `20261226130000_message_reactions` ва баъди migration-ҳои шохаҳои дигар бошад.

## Log
- 2026-12-26 — сохта шуд.
- 2026-12-26 — Ормон тасдиқ кард («approve»), бо ҳамаи пешниҳодҳои `[ASSUMPTION]`.
