---
status: approved
change: "006"
spec: changes/006-follow/spec.md
created: 2026-12-24
---

# 006 — План, қисми 2: экранҳо

## Approach

Қисми 1 ҳамаи роҳҳои серверро дод, ин қисм онҳоро дар сайт нишон медиҳад. Ҳама чиз дар папкаи нави `frontend/src/features/follow/` аст: як тугмаи follow, як рӯйхати одамон ва дархостҳо ба сервер. Саҳифаҳои мавҷуда (профил, дархостҳо, «Ёфтани дӯстон», қисми рост, танзимот) онҳоро истифода мебаранд. Дар сервер танҳо як майдон илова мешавад: `followState` дар профил.

Шоха: `work/2026-12-24-006-follow-screens` аз `main`, баъди merge-и қисми 1.

## Decisions

- D12 — `GET /users/:username` майдони `followState` мегирад: `none`, `requested`, `following` (хоҳиши Ормон). Қоидаи он аз `follows.service.ts` меояд, то дар рӯйхат ва профил якхела бошад.
- D13 — Тугма аввал ҷавоби серверро интизор мешавад, баъд ҳолатро иваз мекунад. То он вақт ғайрифаъол аст. Пас дар хато ҳолати пештара худ аз худ мемонад (AC25), ва дар зери тугма паёми хато мебарояд.
- D14 — Баъди follow одам то навсозии рӯйхат дар ҷояш мемонад, танҳо тугмааш иваз мешавад, то корбар натиҷаро бинад `[ASSUMPTION]`.
- D15 — Рӯйхатҳои 10-тоӣ тугмаи «Боз нишон деҳ» доранд, на боркунии худкор `[ASSUMPTION]`.
- D16 — Рӯйхатҳои обуначиён ва обунаҳо саҳифаҳои худро доранд: `/u/<username>/followers` ва `/u/<username>/following`. Шумораҳои профил ба онҳо мебаранд, агар мӯҳтаво намоён бошад.
- D17 — Дар профили пӯшида ба ҷойи табҳо қулф ва «Ин аккаунт пӯшида аст» меистад (R-022).
- D18 — Рақам дар меню аз `GET /me/follow-requests?limit=1` меояд. Он баъди қабул ва рад дарҳол, ва дар дигар ҳолат ҳар 60 сония нав мешавад `[ASSUMPTION]`. Аз 99 зиёд «99+» нишон медиҳад `[ASSUMPTION]`.
- D19 — Ивазкунаки аккаунт дар `/settings/account` меистад, мувофиқи spec.
- D20 — Матнҳо дар файли нави `locales/{tg,ru,en}/follow.json`. Китобхонаи нав лозим нест.

## Contracts

```ts
// Сервер: GET /api/users/:username
profile: { …майдонҳои 003, followState: 'none' | 'requested' | 'following' }

// Сайт: frontend/src/features/follow/
type FollowState = 'none' | 'requested' | 'following';
type Person = { id: string; username: string; fullName: string; avatarUrl: string | null; followState: FollowState };

<FollowButton person={{ id, username, followState }} />
<PeopleList list={usePeople('/users/suggestions')} empty={…} />
usePeople(path)          // рӯйхати 10-тоӣ бо «Боз нишон деҳ»
useRequestCount()        // рақам барои меню
```

Калидҳои cache: `["user", username]` мисли 003, `["people", path]`, `["follow-requests"]`, `["privacy"]`.

## Files

- **Нав:** `frontend/src/features/follow/api.ts`, `follow-button.tsx`, `people-list.tsx`, `follow-list-page.tsx`, `privacy-switch.tsx`, `follow.test.tsx`; `frontend/src/app/(site)/u/[username]/followers/page.tsx` ва `following/page.tsx`; `frontend/src/locales/{tg,ru,en}/follow.json`.
- **Тағйир дар сайт:** `features/profile/profile-page.tsx`, `features/profile/use-profile.ts`, `features/requests/requests-page.tsx`, `features/notifications/notifications-page.tsx`, `features/welcome/welcome-pages.tsx`, `features/auth/account-page.tsx`, `shell/suggestions.tsx`, `shell/side-menu.tsx`, `test/fake-server.ts`.
- **Тағйир дар сервер:** `backend/src/modules/users/users.service.ts`, `backend/src/modules/follows/follows.service.ts`, `backend/tests/users.test.ts`.

## Tasks

- [x] T7 — `followState` дар `GET /users/:username` · AC: 006-AC2, 006-AC22 · files: backend/src/modules/users/users.service.ts, backend/src/modules/follows/follows.service.ts, backend/tests/users.test.ts
- [x] T8 — Тугмаи follow ва он дар профил; профили пӯшида бо қулф · AC: 006-AC2, 006-AC3, 006-AC25, 006-AC27 · files: frontend/src/features/follow/api.ts, frontend/src/features/follow/follow-button.tsx, frontend/src/features/profile/profile-page.tsx, frontend/src/features/profile/use-profile.ts, frontend/src/locales/tg/follow.json, frontend/src/locales/ru/follow.json, frontend/src/locales/en/follow.json, frontend/src/features/follow/follow.test.tsx, frontend/src/test/fake-server.ts
- [x] T9 — Рӯйхати одамон: «Ёфтани дӯстон» ва қисми рост · AC: 006-AC21, 006-AC22, 006-AC23, 006-AC24 · files: frontend/src/features/follow/people-list.tsx, frontend/src/features/welcome/welcome-pages.tsx, frontend/src/shell/suggestions.tsx, frontend/src/features/follow/follow.test.tsx
- [x] T10 — Дархостҳо: саҳифа, сатр дар «Огоҳиномаҳо» ва рақам дар меню · AC: 006-AC7, 006-AC10, 006-AC24, 006-AC25 · files: frontend/src/features/requests/requests-page.tsx, frontend/src/features/notifications/notifications-page.tsx, frontend/src/shell/side-menu.tsx, frontend/src/features/follow/follow.test.tsx
- [x] T11 — Саҳифаҳои обуначиён ва обунаҳо, нест кардани обуначӣ · AC: 006-AC16, 006-AC17, 006-AC24 · files: frontend/src/features/follow/follow-list-page.tsx, frontend/src/app/(site)/u/[username]/followers/page.tsx, frontend/src/app/(site)/u/[username]/following/page.tsx, frontend/src/features/profile/profile-page.tsx, frontend/src/features/follow/follow.test.tsx
- [x] T12 — Ивазкунаки аккаунти пӯшида; санҷиш дар браузер (360, 768, 1280 px, се забон, ду намуд) · AC: 006-AC13, 006-AC25, 006-AC27 · files: frontend/src/features/follow/privacy-switch.tsx, frontend/src/features/auth/account-page.tsx, frontend/src/features/follow/follow.test.tsx, changes/006-follow/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 006-AC2 | T7, T8 | tests `[006-AC2] the profile knows my request`, `[006-AC2] the button says the request is sent` + browser walk |
| 006-AC3 | T8 | test `[006-AC3] pressing again brings the follow button back` + browser walk |
| 006-AC7 | T10 | test `[006-AC7] the requests page has accept and reject` + browser walk |
| 006-AC10 | T10 | test `[006-AC10] the menu shows the number and hides zero` + browser walk |
| 006-AC13 | T12 | test `[006-AC13] the switch shows the stored state` + browser walk |
| 006-AC16 | T11 | test `[006-AC16] followers and following have their pages` + browser walk |
| 006-AC17 | T11 | test `[006-AC17] only the owner can remove a follower` + browser walk |
| 006-AC21 | T9 | test `[006-AC21] find friends shows people and more of them` + browser walk |
| 006-AC22 | T7, T9 | test `[006-AC22] a waiting person has the right button` |
| 006-AC23 | T9 | test `[006-AC23] the right column asks for five people` + browser walk 1279 ва 1280 px |
| 006-AC24 | T9, T10, T11 | test `[006-AC24] empty, loading and failed lists` + browser walk |
| 006-AC25 | T8, T10, T12 | test `[006-AC25] a failed action keeps the old state and shows an error` |
| 006-AC27 | T8, T12 | test `[006-AC27] the texts exist in three languages` + browser walk |

AC-ҳои дигар дар қисми 1 исбот шудаанд.

Must NOT:

- `schema.prisma` тағйир намеёбад: `git diff --stat main`.
- Тугмаи follow дар профили худам ва дар назди худам дар рӯйхат намебарояд: test `[006-AC16] …`.

## Risks

- **Файлҳои умумӣ.** `side-menu.tsx`, `suggestions.tsx`, `profile-page.tsx` ва `welcome-pages.tsx`-ро Ормон навиштааст. Тағйирҳо хурд нигоҳ дошта мешаванд.
- **Тестҳои мавҷуда.** Тестҳои 001, 003 ва 024, ки рӯйхати холиро интизоранд, бояд ҷавоби сервери сохтаро гиранд; ҳар иваз дар Log навишта мешавад.
- **Вақт.** Агар вақт нарасад, ТЗ «Ёфтани дӯстон»-ро баъди репост ва фишурдани видео мебурад. T7, T8 ва T10 аввал меоянд.

## Log
- 2026-12-24 — сохта шуд. Ормон: `frontend/` барои 006 кушода аст, `followState` ба план дарояд.
- 2026-12-24 — T7–T12 иҷро шуданд, дар як commit, барои вақт. Шоха аз шохаи қисми 1 сар шуд, на аз `main`: Ормон қисми 1-ро 25 декабр merge мекунад.
- 2026-12-24 — ↔ тестҳои мавҷуда: `[003-AC1]` ва `[003-AC15]` майдони `followState`-ро мегиранд; `[001-AC5]` рӯйхатро интизор мешавад ва сервери сохтаи `shell.test.tsx` рӯйхатҳои холӣ медиҳад.
