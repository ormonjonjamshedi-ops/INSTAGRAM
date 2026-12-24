---
status: approved
change: "024"
spec: changes/024-full-shell/spec.md
created: 2026-12-24
---

# 024 — План

## Approach

Танҳо сайт тағйир меёбад, сервер ва база не. Ҳар функсия папкаи худро дар `frontend/src/features/` мегирад, бо як саҳифаи содда. Меню ҳамаи бандҳоро нишон медиҳад. Аъзои гурӯҳ баъд танҳо саҳифаи худро пур мекунад ва ба файли каси дигар даст намезанад.

## Decisions

- D1 — Дар `menu.ts` ба ҷойи `enabled` майдони `phone: 'top' | 'bottom'` меояд: пинҳон кардан дигар лозим нест, ҷойи банд дар телефон лозим аст.
- D2 — Суроғаҳо: `/search`, `/explore`, `/reels`, `/messages`, `/notifications`, `/requests`, `/create`, `/profile`. Профили дигарон суроғаи худро дар 003 мегирад.
- D3 — Матнҳо дар файли нави `locales/*/pages.json`, то `shell.json` калон нашавад.
- D4 — Шумораҳои профил ҳоло 0 дар код мебошанд: функсияи пост ва follow нест, пас ин рост аст. 003, 005 ва 006 онҳоро аз сервер мегиранд.
- D5 — Китобхонаи нав лозим нест.
- D6 — Шоха аз шохаи 002 сар мешавад, чунки саҳифаҳо корбари даромадаро талаб мекунанд ва 002 ҳанӯз дар `main` нест.

## Contracts

```ts
type MenuItem = { key: MenuKey; to?: string; icon: LucideIcon; phone: 'top' | 'bottom' };
```

## Tasks

- [x] T1 — Менюи пурра, ҷойгиршавӣ дар телефон ва роҳҳои ҳашт саҳифа · AC: 024-AC1, 024-AC2, 024-AC3 · files: frontend/src/app/menu.ts, frontend/src/app/side-menu.tsx, frontend/src/app/more-menu.tsx, frontend/src/app/layout.tsx, frontend/src/app/router.tsx, frontend/src/app/shell.test.tsx, frontend/src/app/pages.test.tsx
- [x] T2 — Асосӣ, Ҷустуҷӯ, Explore, Reels · AC: 024-AC4, 024-AC5, 024-AC6, 024-AC11 · files: frontend/src/app/home-page.tsx, frontend/src/features/search/search-page.tsx, frontend/src/features/explore/explore-page.tsx, frontend/src/features/reels/reels-page.tsx, frontend/src/shared/i18n/index.ts, frontend/src/locales/tg/pages.json, frontend/src/locales/ru/pages.json, frontend/src/locales/en/pages.json
- [x] T3 — Паёмҳо, Огоҳиномаҳо, Дархостҳо, Сохтан, Профил · AC: 024-AC7, 024-AC8, 024-AC9, 024-AC10, 024-AC11 · files: frontend/src/features/messages/messages-page.tsx, frontend/src/features/notifications/notifications-page.tsx, frontend/src/features/requests/requests-page.tsx, frontend/src/features/create/create-page.tsx, frontend/src/features/profile/profile-page.tsx
- [x] T4 — Се забон, ду намуд, санҷиш дар браузер (360, 768, 1280 px) ва README · AC: 024-AC2, 024-AC12 · files: frontend/src/app/pages.test.tsx, README.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 024-AC1 | T1 | test `[024-AC1] menu has all ten items in order` + browser walk |
| 024-AC2 | T1, T4 | test `[024-AC2] phone places` + browser walk 360 px |
| 024-AC3 | T1 | test `[024-AC3] every item opens its own page` |
| 024-AC4 | T2 | test `[024-AC4] home has stories and the empty feed` |
| 024-AC5 | T2 | test `[024-AC5] search page` |
| 024-AC6 | T2 | test `[024-AC6] explore and reels` + browser walk |
| 024-AC7 | T3 | test `[024-AC7] messages has a list and a chat` + browser walk |
| 024-AC8 | T3 | test `[024-AC8] notifications and requests` |
| 024-AC9 | T3 | test `[024-AC9] create page` |
| 024-AC10 | T3 | test `[024-AC10] profile shows the real user, zeros and tabs` |
| 024-AC11 | T2, T3 | test `[024-AC11] unfinished controls are disabled` |
| 024-AC12 | T4 | test `[024-AC12] pages in three languages` + browser walk |

## Risks

- **Вақт.** Ин функсияи нав нест, танҳо қолаб аст. То 26 декабр функсияҳои мавҷи 1 (003–011) ҳанӯз мондаанд.
- **Бархӯрд.** Логотип (023) низ `side-menu.tsx`-ро иваз мекунад, бояд баъди 024 сар шавад.
- **Merge.** Тартиб: 001, 002, баъд 024.

## Log
- 2026-12-24 — сохта шуд.
- 2026-12-24 — T1–T4 иҷро шуданд. Тестҳои ҳамаи вазифаҳо дар як commit ва код дар як commit, барои вақт.
- 2026-12-24 — ↔ D1: ба ҷойи майдони `phone` дар ҳар банд рӯйхати `phoneBottom` дар `menu.ts`, чунки тартиби поёни телефон аз тартиби меню фарқ дорад. Тести `[001-AC2]` нест шуд, онро `[024-AC1]` иваз мекунад. Файли иловагӣ: `shared/ui/button-style.ts`.
- 2026-12-24 — санҷиш дар браузер бо сервери сохта: 9 саҳифа × 3 забон дар 360×740, 768×1024 ва 1280×600 — бе варақзании уфуқӣ, ҳамаи 10 банд намоён ва пахшшаванда; намуди торик; хатои консол нест.
- 2026-12-24 — ↔ AC1, AC2: бо расми Ормон («айнан мисли Instagram, иконҳо ва шакл») тартиби меню иваз шуд: Асосӣ, Reels, Паёмҳо, Ҷустуҷӯ, Explore, Огоҳиномаҳо, Дархостҳо, Сохтан, Профил, Бештар. Матни spec баста аст, барои ҳамин фарқ дар ин ҷо қайд мешавад. Илова: иконҳои худӣ (`shared/ui/icons.tsx`), `shared/ui/avatar.tsx`, қатори худи корбар дар қисми рост, тугмаи «Паёмҳо» дар кунҷ (аз 1280 px). Логотип ва градиенти Instagram гирифта нашуданд (R-049, R-050).
- 2026-12-24 — ↔ AC1, AC2, AC3, AC6, AC8: бо хоҳиши Ормон (расм) Explore аз меню ва сайт гирифта шуд; «Дархостҳо» банди меню нест, сатри болоии «Огоҳиномаҳо» аст ва `/notifications/requests`-ро мекушояд. Меню 8 банд дорад. Барои 006: шумораи дархостҳо (R-019) дар «Огоҳиномаҳо» меистад. Барои 014: Explore (R-066) дар ТЗ мондааст, ҷояш ҳангоми 014 муайян мешавад.
- 2026-12-24 — бо хоҳиши Ормон (расм) логотипи тасдиқшуда (`design/logo/v2`) дар меню ба ҷойи матни «Lahza» гузошта шуд: `app/logo.tsx`, тест `[001-AC23]`. Боқимондаи 023 (даромадан, бақайдгирӣ, экрани интизорӣ, варақаи браузер, нишонаи телефон) дар 023 мемонад.
- 2026-12-24 — ↔ бо хоҳиши Ормон: дар меню танҳо нишонаи логотип мемонад, навиштаҷоти «Lahza» гирифта шуд (ном барои хонандаи экран мондааст). Инро дар spec-и 023 ба назар гирифтан лозим.
- 2026-12-24 — ↔ AC1: бо хоҳиши Ормон («Компютер, аз 1280 px: танҳо иконка») навиштаи бандҳои меню дар ҳамаи паҳноҳо гирифта шуд. Меню дар компютер ҳамеша 72 px аст. Ном барои хонандаи экран ва ҳангоми бурдани муш мемонад. Тест `[024-AC1] the menu shows only icons…`, браузер: 360, 768, 1280 px.
- 2026-12-24 — ↔ AC1: бо хоҳиши Ормон («айнан мисли Instagram») меню аз 768 px боло аввал пӯшида аст (72 px, танҳо иконка) ва бо бурдани муш, бо Tab ё ҳангоми кушода будани «Бештар» то 244 px кушода шуда, номҳоро нишон медиҳад. Он болои саҳифа кушода мешавад, саҳифа намеҷунбад. Дар экрани ламсии бе муш танҳо иконкаҳо мемонанд. Тест `[024-AC1] the menu is closed…`, браузер: 360, 768, 1280 px.
- 2026-12-24 — CR-004 тасдиқ шуд: нишонаи кабуд дар меню бо нишонаи дастнавис (`design/logo/v3`) иваз шуд. Расм файли алоҳида аст (`app/logo-mark.svg`), то рангҳои логотип ба рангҳои сайт омехта нашаванд (R-049). Тест `[001-AC23]`.
- 2026-12-24 — бо хоҳиши Ормон заминаи нишона рангҳои Instagram-ро гирифт (ниг. CR-004, «Илова баъди тасдиқ»).
- 2026-12-24 — бо хоҳиши Ормон навиштаҷоти логотип ҳангоми кушода шудани меню (курсор, Tab, «Бештар») дар паҳлӯи нишона мебарояд. Тест `[001-AC23] the written name…`, браузер: 1280 px, ҳарду намуд, ва 360 px.
