---
status: approved
change: "022"
spec: changes/022-demo-data/spec.md
created: 2026-12-25
---

# 022 — План

## Approach

Ҳамаи мӯҳтаво (одамон, постҳо, комментҳо) дар як файли оддӣ навишта мешавад, суратҳо дар `backend/demo/` меистанд. Як функсия онҳоро дар як транзаксия ба база мегузорад. Онро ду ҷо даъват мекунад: фармони `npm run demo` ва оғози сервер, агар `DEMO_PASSWORD` бошад. База, экран ва китобхонаҳо тағйир намеёбанд.

## Decisions

- D1 — Ҳар чизи намоишӣ `id`-и доимӣ дорад, ки аз номи он ҳисоб мешавад. Аз рӯи он маълум аст, ки чӣ аллакай ҳаст, ва такрор чизеро дучанд намекунад.
- D2 — Ҳама кор дар як транзаксия ва бо қулфи PostgreSQL (`pg_advisory_xact_lock`): хато чизе намемонад, ду иҷрои ҳамзамон якдигарро интизор мешаванд.
- D3 — Пеш аз навиштан санҷида мешавад, ки username, email ва телефон аз они каси дигар нестанд (касе, ки `id`-и намоишӣ надорад). Агар бошанд, фармон қатъ мешавад.
- D4 — Чизи мавҷуда иваз намешавад, ҳатто агар касе аз аккаунти намоишӣ онро таҳрир карда бошад. Танҳо пароли аккаунтҳои намоишӣ ба `DEMO_PASSWORD` баробар карда мешавад, вагарна баъди иваз кардани танзим даромадан намешавад.
- D5 — Санаҳо аз вақти иҷро ба қафо ҳисоб мешаванд («3 рӯз пеш»), то дар рӯзи намоиш нав намоянд.
- D6 — Hashtag-ҳоро `findHashtags`-и 005 меёбад. Қоидаи нав навишта намешавад.
- D7 — Сервер аввал кор сар мекунад, баъд додаҳоро дар паҳлӯ месозад. Хато танҳо ба лог бо `redact` навишта мешавад ва серверро намебандад.
- D8 — Суратҳо аз Unsplash тавассути picsum.photos: WebP, то 1080 px, барои профил 320 px. Онҳо як бор дар вақти сохтан гирифта ва дар репозиторий нигоҳ дошта мешаванд; сайт аз интернет чизе намегирад. Ҳар сурат бо чашм санҷида мешавад: чеҳраи шинохташаванда, бренд ё навиштаҷоти бегона нест.

- D9 — 10 reel аз суратҳои ҳамин рӯйхат сохта шудаанд: ҳаракати камера, барф, борон, буғ ва мусиқии худсохт. Ҳамин тавр ҳуқуқи бегона нест ва сайт аз интернет чизе намегирад. Постҳои нав дар охири рӯйхат меистанд, то like-и постҳои кӯҳна иваз нашавад.

## Contracts

```text
npm run demo -w backend      DEMO_PASSWORD, DATABASE_URL аз танзим
  0: «Demo data is ready: 12 people, 46 posts»
  1: «Missing setting: DEMO_PASSWORD» | «This username belongs to a real person: …»
```

```ts
// backend/src/demo/fill-demo.ts
fillDemo(db: PrismaClient, password: string, now?: Date): Promise<void>
```

База, API ва экран: бе тағйир.

## Files

- Нав: `backend/src/demo/demo-content.ts` (матнҳо), `backend/src/demo/fill-demo.ts`, `backend/src/demo/run-demo.ts` (фармон), `backend/demo/*.webp`, `backend/demo/SOURCES.md`, `backend/tests/demo.test.ts`.
- Тағйир: `backend/package.json` (фармон), `package.json` (фармон аз реша), `backend/src/server.ts`, `backend/src/core/config.ts` (`DEMO_PASSWORD`, ихтиёрӣ), `backend/src/modules/auth/auth.rules.ts` (танҳо `export` барои қоидаи парол), `render.yaml`, `README.md`.

## Tasks

- [x] T1 — Суратҳо ва рӯйхати манбаъҳо · AC: 022-AC12, 022-AC13 · files: backend/demo/, backend/tests/demo.test.ts
- [x] T2 — Мӯҳтаво ва пур кардани база: одамон, постҳо, робитаҳо, такрор, ҳимояи додаҳои воқеӣ · AC: 022-AC1, 022-AC2, 022-AC3, 022-AC4, 022-AC5, 022-AC6, 022-AC7, 022-AC8, 022-AC10 · files: backend/src/demo/demo-content.ts, backend/src/demo/fill-demo.ts, backend/tests/demo.test.ts
- [x] T3 — Фармон, танзими парол ва оғози сервер · AC: 022-AC9, 022-AC11 · files: backend/src/demo/run-demo.ts, backend/src/server.ts, backend/src/core/config.ts, backend/src/modules/auth/auth.rules.ts, backend/package.json, package.json, render.yaml, backend/tests/demo.test.ts, backend/tests/config.test.ts
- [x] T4 — Санҷиш дар браузер, README, далелҳо · AC: 022-AC14 · files: README.md, changes/022-demo-data/evidence.md
- [x] T5 — Reels-и намоишӣ · AC: 022-AC2, 022-AC13, 022-AC15 · files: backend/demo/, backend/src/demo/demo-content.ts, backend/src/demo/fill-demo.ts, backend/tests/demo.test.ts

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 022-AC1 | T2 | test `[022-AC1] twelve people with a photo and a bio, one is private` |
| 022-AC2 | T2 | test `[022-AC2] 46 posts of the last 30 days` |
| 022-AC3 | T2 | test `[022-AC3] follows, a request, likes, comments, saves and reposts` |
| 022-AC4 | T2 | test `[022-AC4] the data keeps the rules of the site` |
| 022-AC5 | T2 | test `[022-AC5] a second run and two runs at once double nothing`, `[022-AC5] a deleted post comes back` |
| 022-AC6 | T2 | test `[022-AC6] real people and their likes stay as they were` |
| 022-AC7 | T2 | test `[022-AC7] a taken username stops everything` |
| 022-AC8 | T2 | test `[022-AC8] an error in the middle leaves nothing` |
| 022-AC9 | T3 | test `[022-AC9] no or a short password: refused, the password is not shown` |
| 022-AC10 | T2 | test `[022-AC10] a demo person can log in` |
| 022-AC11 | T3 | test `[022-AC11] the server fills the data at the start and works without it` |
| 022-AC12 | T1 | test `[022-AC12] every photo has its source`; дидани ҳар сурат бо чашм |
| 022-AC13 | T1 | test `[022-AC13] the photos are small` |
| 022-AC14 | T4 | браузер: компютер ва 360 px, равшан ва торик |
| 022-AC15 | T5 | се тести `[022-AC15]`; браузер, 360 px |

Must NOT: база бетағйир (`git diff main -- backend/prisma` холӣ), `package-lock.json` бетағйир; парол дар `[022-AC9]`; нақши корбарон `USER` ва email дар `.example` дар `[022-AC1]`.

## Risks

- **Хотираи Render 512 МБ:** суратҳо як-як хонда мешаванд, на ҳама якҷоя.
- **Репозиторий тақрибан 5-10 МБ калон мешавад.** Ҳадди 10 МБ тест дорад.
- **Лента, like ва таби репостҳо** то merge-и 011 дар экран нестанд; додаҳояшон дар база ҳастанд. Баъди merge аз нав дидан лозим.
- **Пароли намоишӣ дар сайти ҷамъиятӣ:** касе, ки онро медонад, аз номи одами намоишӣ навишта метавонад. Онро танҳо ба устод диҳед.

## Log
- 2026-12-25 — сохта шуд.
- 2026-12-25 — T1–T4 тайёр. Файли иловагӣ: `backend/src/demo/start-demo.ts`.
- 2026-12-25 — T5: 10 reel бо дархости Муҳаммадалӣ.
