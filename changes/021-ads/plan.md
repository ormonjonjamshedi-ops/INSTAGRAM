---
status: approved
change: "021"
spec: changes/021-ads/spec.md
created: 2026-12-26
---

# 021 — План: реклама ҳамчун сатри иловагии пост

## Approach

Реклама як сатри `Ad` дар назди пост аст: кай сар шуд ва кай тамом мешавад. Худи пост тағйир намеёбад, пас like, коммент, захира ва шикоят бе коди нав кор мекунанд. Лента ва Reels тартиби худро нигоҳ медоранд; рекламаҳо аз дархости алоҳида меоянд ва сайт онҳоро дар ҷойҳои муайян мегузорад, мисли молҳои магоза (034-D5).

## Decisions

- D1 — **Ҷадвали `Ad` 1:1 бо `Post`**, на сутунҳо дар `Post`: пости бе реклама чизи зиёдатӣ надорад, ва бо нест шудани пост реклама ҳам нест мешавад (`onDelete: Cascade`).
- D2 — **Бе корҳои заминавӣ.** Рекламаи тамомшуда бо шарти `endsAt > now` дар дархост пинҳон мешавад. Гузоштани нав ҳамон сатрро нав мекунад.
- D3 — **Ҳамаи шартҳои нишон додан дар як ҷой** (`ads.service.ts`): мӯҳлат, аккаунти кушода, манъ, блок, на пости худам. Аккаунти пӯшида дар лаҳзаи хондан санҷида мешавад.
- D4 — **Ҷойҳо:** баъди 3, 8, 13 ва ғайра. Мол баъди 5, 10, 15 меистад, пас реклама ва мол ҳеҷ гоҳ паҳлӯи ҳам намеоянд.
- D5 — **Reels рекламаро пеш аз кушодани рӯйхат мепурсад** ва мунтазири ҷавоб ё хато мешавад: reel набояд аз зери ангушт ҷаҳад. Лента мунтазир намешавад.
- D6 — **Рӯзи тамомшавӣ** (`ad.endsAt`) танҳо дар ҷавоб ба соҳиби пост аст.
- D7 — ADR лозим нест: ин такрори роҳи ADR-0008 аст ва осон бекор мешавад.

## Contracts

```prisma
model Ad { postId String @id, startedAt DateTime, endsAt DateTime }
```

```text
PUT    /api/ads/:postId   { days: 1 | 3 | 7 }   200 { post }
                          400 VALIDATION_ERROR · 403 FORBIDDEN, PRIVATE_ACCOUNT · 404 · 409 ALREADY_AD
DELETE /api/ads/:postId                         200 { post }   403 · 404
GET    /api/ads           ?place=feed&limit&cursor    200 { items: PostView[], nextCursor }
GET    /api/ads           ?place=reels&limit&cursor   200 { items: ReelView[], nextCursor }

PostView += ad: { endsAt } танҳо барои соҳиб ва танҳо дар вақти реклама
```

## Tasks

- [x] T1 — База ва сервер: гузоштан, қатъ кардан, рӯйхат барои лента ва Reels · AC: 021-AC1, 021-AC2, 021-AC3, 021-AC4, 021-AC5, 021-AC6, 021-AC7, 021-AC8 · files: backend/prisma/, backend/src/modules/ads/, backend/src/modules/posts/posts.service.ts, backend/src/modules/reels/reels.service.ts, backend/src/app.ts, backend/tests/ads.test.ts
- [x] T2 — Сайт: «Реклама кардан» ва «Қатъ кардан» дар пости худ · AC: 021-AC1, 021-AC2, 021-AC3 · files: frontend/src/features/ads/, frontend/src/features/post/api.ts, frontend/src/features/post/owner-actions.tsx, frontend/src/locales/
- [x] T3 — Сайт: реклама дар лента ва дар Reels · AC: 021-AC5, 021-AC6, 021-AC8 · files: frontend/src/features/feed/, frontend/src/features/reels/, frontend/src/features/ads/
- [ ] T4 — Роҳ дар браузер, README, evidence · AC: 021-AC9 · files: README.md, changes/021-ads/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 021-AC1 | T1, T2 | тест `[021-AC1] …`: 1, 3 ва 7 рӯз; браузер |
| 021-AC2 | T1, T2 | тест `[021-AC2] …`: ҳар сабаб алоҳида |
| 021-AC3 | T1, T2 | тест `[021-AC3] …`: қатъ ва аз нав; браузер |
| 021-AC4 | T1 | тест `[021-AC4] …`: мӯҳлат, нест кардан, пӯшидан |
| 021-AC5 | T1, T3 | тест `[021-AC5] …`: 2, 3, 8 пост; браузер |
| 021-AC6 | T1, T3 | тест `[021-AC6] …`: видео ва сурат, таби дӯстон; браузер |
| 021-AC7 | T1 | тест `[021-AC7] …`, барои ҳар истисно |
| 021-AC8 | T1, T3 | тест `[021-AC8] …`: like, коммент, захира, шикоят |
| 021-AC9 | T4 | тест `[021-AC9] …` (клавиатура, се забон); браузер 360 ва 1280 px |

Must NOT: ҳамаи тестҳои пештара бе тағйири маъно мегузаранд; хатои `/api/ads` лента ва Reels-ро намешиканад; `ad` дар ҷавоб ба дигарон нест.

## Risks

- **Вақт.** Намоиш имрӯз соати 18:00 аст. Баъди 16:00 merge тавсия намешавад.
- **Render.** То ислоҳи `MAIL_FROM` реклама дар сайти зинда кор намекунад; сайти нав бо сервери кӯҳна набояд вайрон шавад.
- **Як reel ду бор** (дар ҷойи худ ва ҳамчун реклама): калиди алоҳида дар рӯйхат ва тест.
- **032 (зангҳо)** ҳам `schema.prisma`-ро тағйир медиҳад. Кӣ дуюм merge шавад, `main`-ро мегирад.

## Log
- 2026-12-26 — сохта шуд.
- 2026-12-26 — Ормон тасдиқ кард («go»), бо ҳамаи пешниҳодҳои `[ASSUMPTION]`.
