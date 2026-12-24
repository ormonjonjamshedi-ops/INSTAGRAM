---
status: approved
change: "010"
spec: changes/010-saved/spec.md
created: 2026-12-24
---

# 010 — План: захира

## Approach

Ҷадвали `SavedPost` бо майдони `keepVisible` аз 001 ҳаст, пас migration ва китобхонаи нав лозим нест. Аввал дар `core/access` қоидаи дидани пост истиснои захираро мегирад ва санҷиши алоҳида барои like ва коммент пайдо мешавад. Баъд модули хурди `saves` захира ва баровардро месозад. Ин қисми 1 аст, он ба 005 вобаста нест ва зуд ба PR меравад, чунки 008, 009 ва 011 ба `core/access` такя мекунанд.

Қисми 2 баъди merge-и 005 меояд: рӯйхат бо `toPostViews`, таб бо `PostGrid` ва тугма дар саҳифаи пост.

## Decisions

- D1 — Қоидаи «кӣ постро мебинад» як шарти база аст: `visiblePosts(viewerId)`. `canViewPost` ва рӯйхати захираҳо ҳарду онро истифода мебаранд. Сабаб: рӯйхат бояд дар худи база филтр шавад, вагарна саҳифаи 10-тоӣ нопурра мебарояд (AC8). 011 истиснои репостро ҳамин ҷо, бо як сатр, илова мекунад.
- D2 — `canReactToPost` аз `canViewPost` ҷудост. Сабаб: захира ҳуқуқи дидан медиҳад, вале на like ва коммент (R-024, банди 5). Ҳоло он танҳо `canViewContent`-и муаллифро месанҷад, 011 репостро илова мекунад. 008 ва 009 маҳз ҳаминро даъват мекунанд, на `canViewPost`.
- D3 — `setPrivacy` ҳолатро танҳо вақте иваз мекунад, ки он дар ҳақиқат дигар аст, ва дар ҳамон transaction `keepVisible = true` мегузорад. Агар аккаунт аллакай пӯшида бошад, ҳеҷ захира тағйир намеёбад (AC12).
- D4 — Захираи такрорӣ сатри мавҷударо иваз намекунад, пас сана ва `keepVisible` мемонанд (AC3). Баровардан сатрро нест мекунад, пас истисно ҳам меравад (AC14).
- D5 — `PUT` ҳуқуқро бо `canViewPost` месанҷад. `DELETE` намесанҷад ва ҳамеша `204` медиҳад: захираи худро ҳамеша баровардан мумкин аст, ва ҷавоб дар бораи пост чизе намегӯяд.
- D6 — Роҳҳо дар модули `saves` мемонанд, ҳарчанд суроғааш `/posts/:id/save` аст. Ба файлҳои 005 даст намерасонем.
- D7 — `readPage` ва `makeCursor` аз `follows` ба `core/page.ts` мегузаранд, рафторашон тағйир намеёбад. Сабаб: модул файли модули дигарро намекушояд, ва рӯйхати захираҳо, лента ва комментҳо ҳамонро мехоҳанд. Нусхаи 005-ро Муҳаммадалӣ, агар хоҳад, баъд иваз мекунад.
- D8 — Тугма ҷавоби серверро интизор мешавад ва баъд ҳолатро нав мекунад, мисли тугмаи follow. Баъди муваффақият `["saved"]`, `["post", id]`, `["feed"]` ва `["user"]` аз нав пурсида мешаванд.
- D9 — `SaveButton` дар саҳифаи пости 005, дар назди «Мубодила» меистад. Вақте 008 қатори панҷ тугмаро месозад, ҳамин компонентро ба он ҷо мебарад.

## Contracts

```ts
// backend/src/core/access.ts
visiblePosts(viewerId: string): Prisma.PostWhereInput
canViewPost(db: PrismaClient, viewerId: string, postId: string): Promise<boolean>     // акнун бо истиснои захира
canReactToPost(db: PrismaClient, viewerId: string, postId: string): Promise<boolean>  // like ва коммент

// backend/src/core/page.ts, аз follows.schema.ts бе тағйири рафтор
readPage(query: unknown): Page
makeCursor(place: Place): string

// backend/src/modules/saves/saves.service.ts
savePost(db: PrismaClient, myId: string, postId: string): Promise<void>
unsavePost(db: PrismaClient, myId: string, postId: string): Promise<void>
listSaved(db: PrismaClient, myId: string, page: Page): Promise<{ items: PostView[]; nextCursor: string | null }>

// frontend/src/features/saves/save-button.tsx
SaveButton({ postId, isSaved }: { postId: string; isSaved: boolean })
```

```text
PUT    /api/posts/:id/save            204 · 404 NOT_FOUND
DELETE /api/posts/:id/save            204
GET    /api/me/saved?cursor&limit     200 { items: PostView[], nextCursor }   400 VALIDATION_ERROR
Ҳама бе сессия                        401 UNAUTHENTICATED
```

## Files

- **Нав:** `backend/src/core/page.ts`, `backend/src/modules/saves/saves.routes.ts`, `backend/src/modules/saves/saves.service.ts`, `backend/tests/saves.test.ts`, `frontend/src/features/saves/api.ts`, `frontend/src/features/saves/save-button.tsx`, `frontend/src/features/saves/saved-posts.tsx`, `frontend/src/features/saves/saves.test.tsx`, `frontend/src/locales/{tg,ru,en}/saves.json`.
- **Тағйир:** `backend/src/core/access.ts`, `backend/src/app.ts` (танҳо пайваст), `backend/src/modules/follows/` (`setPrivacy` ва import-и `core/page`), `frontend/src/features/profile/profile-page.tsx` (танҳо таби «Захирашуда»), `frontend/src/features/post/post-page.tsx` (танҳо тугма), `tz/architecture.md` (қисми 6, D1 ва D2), `README.md`.

## Tasks

Қисми 1, ҳамин шоха:

- [x] T1 — Ҳуқуқ: `visiblePosts`, истиснои захира дар `canViewPost`, `canReactToPost`, ва `keepVisible` ҳангоми пӯшидани аккаунт · AC: 010-AC10, 010-AC11, 010-AC12, 010-AC13, 010-AC14 · files: backend/src/core/access.ts, backend/src/modules/follows/follows.service.ts, backend/tests/saves.test.ts, tz/architecture.md
- [x] T2 — Захира ва баровардан · AC: 010-AC1, 010-AC2, 010-AC3, 010-AC4, 010-AC5, 010-AC14 · files: backend/src/modules/saves/saves.routes.ts, backend/src/modules/saves/saves.service.ts, backend/src/app.ts, backend/tests/saves.test.ts
- [x] T3 — Далелҳо, README ва матни PR-и якум · AC: 010-AC13 · files: README.md, changes/010-saved/evidence.md

Қисми 2, шохаи нав аз `main` баъди merge-и қисми 1-и 005:

- [x] T4 — Рӯйхати захираҳо дар сервер, `core/page` · AC: 010-AC1, 010-AC2, 010-AC5, 010-AC6, 010-AC7, 010-AC8, 010-AC10, 010-AC11 · files: backend/src/core/page.ts, backend/src/modules/follows/follows.schema.ts, backend/src/modules/follows/follows.routes.ts, backend/src/modules/follows/follows.service.ts, backend/src/modules/saves/saves.service.ts, backend/src/modules/saves/saves.routes.ts, backend/src/app.ts, backend/tests/saves.test.ts
- [x] T5 — Тугмаи захира дар саҳифаи пост · AC: 010-AC15, 010-AC16, 010-AC17 · files: frontend/src/features/saves/api.ts, frontend/src/features/saves/save-button.tsx, frontend/src/features/saves/saves.test.tsx, frontend/src/features/post/post-page.tsx, frontend/src/locales/tg/saves.json, frontend/src/locales/ru/saves.json, frontend/src/locales/en/saves.json
- [x] T6 — Таби «Захирашуда» · AC: 010-AC6, 010-AC7, 010-AC9, 010-AC17 · files: frontend/src/features/saves/saved-posts.tsx, frontend/src/features/saves/saves.test.tsx, frontend/src/features/profile/profile-page.tsx
- [x] T7 — Санҷиш дар браузер бо ду корбар, далелҳо ва матни PR-и дуюм · AC: 010-AC6, 010-AC10, 010-AC15, 010-AC17 · files: README.md, changes/010-saved/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 010-AC1 | T2, T4 | тест `[010-AC1] a saved post is kept, my own post too` |
| 010-AC2 | T2, T4 | тест `[010-AC2] a removed post leaves only my list` |
| 010-AC3 | T2 | тест `[010-AC3] saving twice keeps one row and the first date`, бо ду дархости ҳамзамон |
| 010-AC4 | T2 | тест `[010-AC4] a hidden and a missing post give the same answer` |
| 010-AC5 | T2, T4 | тест `[010-AC5] a guest gets 401 everywhere` |
| 010-AC6 | T4, T6, T7 | тест `[010-AC6] newest saved first, ten at a time` дар сервер ва сайт; браузер |
| 010-AC7 | T4, T6 | тест `[010-AC7] nobody else gets my list` дар сервер ва сайт |
| 010-AC8 | T4 | тест `[010-AC8] hidden posts are skipped, the page stays full, they come back with the right` |
| 010-AC9 | T6 | тест `[010-AC9] empty, loading, error with a retry` |
| 010-AC10 | T1, T4, T7 | тест `[010-AC10] a post saved before closing stays visible with its files`; браузер |
| 010-AC11 | T1, T4 | тест `[010-AC11] a removed follower loses a post saved after closing` |
| 010-AC12 | T1 | тест `[010-AC12] the last closing counts, closing a closed account changes nothing` |
| 010-AC13 | T1, T3 | тест `[010-AC13] a save does not allow likes and comments` |
| 010-AC14 | T1, T2 | тест `[010-AC14] after removing the save the post is hidden again, others never saw it` |
| 010-AC15 | T5, T7 | тест `[010-AC15] the button changes and the other places are asked again`; браузер |
| 010-AC16 | T5 | тест `[010-AC16] an error keeps the old state, a second press sends nothing` |
| 010-AC17 | T5, T6, T7 | санҷиши забонҳо (`locales.test.ts`); тест `[010-AC17]`; браузер дар 360 px, равшан ва торик |

Must NOT:

- `backend/prisma` нисбат ба `main` ягон фарқ надорад.
- Кӣ захира кардааст: дар ҷавобҳо танҳо `viewer.saved`-и худи бинанда ҳаст, шумора ва рӯйхати захиракунандаҳо нест.
- 006: ҳамаи тестҳои `[006-…]` бе тағйир мегузаранд.

## Risks

- **008 ва 009 `canViewPost`-ро ба ҷойи `canReactToPost` гирифта метавонанд.** Он гоҳ захиракунандаи бегона like ва коммент монда метавонад. Дар README, дар `architecture.md` ва дар PR инро менависем ва ба Амрулло ва Муҳаммадалӣ мегӯем.
- **Қисми 2 ба 005 вобаста аст** (`toPostViews`, `PostGrid`, саҳифаи пост). Агар он то нисфирӯзии 25 декабр merge нашавад, рӯйхати сервер ва тугма аввал сохта мешаванд, таб дар охир. ТЗ ба Ормон иҷозат медиҳад, ки дар норасоии вақт захираро ба мавҷи 2 гузаронад.
- **Захира ва пӯшидани аккаунт маҳз дар як лаҳза.** Чунин захира метавонад истисно нагирад. Дар ин ҳолат пост пинҳон мемонад, яъне хато ба тарафи махфият аст.
- **Бархӯрд бо 005 ва 011** дар `app.ts`, `core/access.ts` ва `profile-page.tsx`. Мо танҳо сатрҳои худро илова мекунем.

## Log
- 2026-12-24 — сохта шуд. Тасдиқ нашудааст.
- 2026-12-24 — тасдиқи Ормон («утверждаю»), spec ва план якҷоя.
- 2026-12-24 — T1 ва T2 иҷро шуданд. Иловагӣ ба AC4: агар муаллиф постро маҳз дар лаҳзаи захира нест кунад, ҷавоб ҳамон `404` аст, на хатои сервер.
- 2026-12-24 — T4–T7 иҷро шуданд. ↔ Қисми 2 дар ҳамин шоха аст, 005 аз `main` якҷоя шуд. ↔ `PostGrid`-и 005 ба `PostGrid` ва `PostList`-и умумӣ тақсим шуд, `frontend/src/features/post/api.ts` ва `post-grid.tsx` низ иваз шуданд.
