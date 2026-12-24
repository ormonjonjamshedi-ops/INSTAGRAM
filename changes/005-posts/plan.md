---
status: approved
change: "005"
spec: changes/005-posts/spec.md
created: 2026-12-24
---

# 005 — План: пост

## Approach

Модули нави `posts` дар сервер постро месозад, медиҳад, таҳрир ва нест мекунад. Аввал `toPostViews` сохта ва push мешавад: 007, 010 ва 011 онро интизоранд. Ҳуқуқро танҳо `canViewPost` ва `canViewContent` месанҷанд.

Дар сайт `features/post` саҳифаи пост ва таби профилро дорад. Дар қисми 2 «Пости нав» файлҳоро аз `useUploadList()` мегирад, таҳрир ҳамон қисмҳоро истифода мебарад. Ҷадвалҳо ва китобхонаҳо тағйир намеёбанд.

## Decisions

- D1 — `toPostViews(db, viewerId, postIds)` ҳуқуқро намесанҷад, даъваткунанда месанҷад. Тартиби `postIds`-ро нигоҳ медорад, пости нестро мепартояд. Барои ҳамаи постҳо як дархост, на барои ҳар пост алоҳида.
- D2 — Сохтан ва таҳрир як transaction мебошанд. Аввал сатри `User`-и худам баста мешавад, баъд сатрҳои файлҳо бо `FOR UPDATE`. `setAvatar` ҳам ҳамин сатри `User`-ро мебандад, пас як файл ҳамзамон сурати профил ва файли пост шуда наметавонад. Қулфи файлҳо намегузорад, ки тозакунии 24-соата ё пости дуюм файлро гирад.
- D3 — Файли нодуруст `400 VALIDATION_ERROR` бо `fields.mediaIds = INVALID` медиҳад, бе сабаб, то касе надонад, ки файли каси дигар вуҷуд дорад.
- D4 — Пости пинҳон ё нест: `404`. Пости намоён, вале на аз они ман, дар `PATCH` ва `DELETE`: `403 FORBIDDEN`.
- D5 — Hashtag = `#` ва баъд ҳарфҳои Unicode (бо аломатҳои иловагӣ), рақам ё `_`, то 100 аломат, ҳарфи хурд, NFC. Ҳад лозим аст, чунки индекси PostgreSQL қимати хеле дарозро қабул намекунад. `PostView.hashtags` аз матн гирифта мешавад, ҷадвалҳои `Hashtag` барои ҷустуҷӯ (014) пур мешаванд.
- D6 — `PATCH` танҳо майдонҳои фиристодашударо иваз мекунад. `mediaIds` тартиби нави пурра аст, файлҳои партофташуда дар ҳамон transaction нест мешаванд.
- D7 — Постҳои профил 10-тоӣ меоянд, `cursor` сана ва `id` дорад, мисли 006. `readPage` дар дохили модули follows аст ва модул ба модули дигар даст намерасонад, пас `posts.schema.ts` нусхаи кӯтоҳи худро дорад. Ба `core` кӯчонидани он қарори Ормон аст, дар PR гуфта мешавад.
- D8 — Намуди `PostView` дар сайт дар `features/post/api.ts` аст, на дар `shared/`.
- D9 — Карусел танҳо файли кушодаро мекашад, барои ҳамин видеои пештара меистад. Кашидани ангушт аз 50 px зиёд файлро иваз мекунад, ғайр аз ҳолате, ки аз поёни видео сар шавад: он ҷо идораи видео аст.
- D10 — Тасдиқи нест кардан дар худи саҳифа кушода мешавад, мисли «Нест кардани аккаунт».
- D11 — Сана бо рақам аст, `24.12.2026, 22:50`, чунки на ҳар браузер номи моҳҳои тоҷикиро медонад.
- D12 — Дар экрани таҳрир файлҳои кӯҳна ва нав дар як рӯйхатанд. `useUploadList` танҳо файлҳои навро мешуморад, пас экрани 005 ҳадди умумии 10-ро худаш месанҷад ва сабтро манъ мекунад.

## Contracts

```ts
// backend/src/modules/posts/posts.service.ts
toPostViews(db: PrismaClient, viewerId: string, postIds: string[]): Promise<PostView[]>

type UserCard = { id: string; username: string; fullName: string; avatarUrl: string | null };
type PostView = {
  id: string;
  author: UserCard;
  caption: string;
  hashtags: string[];
  media: { id: string; kind: 'IMAGE' | 'VIDEO'; url: string; width: number; height: number }[];
  createdAt: string;
  editedAt: string | null;
  counts: { likes: number; comments: number; reposts: number };
  viewer: { liked: boolean; saved: boolean; reposted: boolean; canRepost: boolean; isOwner: boolean };
};
```

```text
POST   /api/posts        { caption, mediaIds }           201 { post }   400
GET    /api/posts/:id                                    200 { post }   404
PATCH  /api/posts/:id    { caption?, mediaIds? }         200 { post }   400 · 403 · 404
DELETE /api/posts/:id                                    204            403 · 404
GET    /api/users/:username/posts?cursor&limit           200 { items: PostView[], nextCursor }   403 PRIVATE_ACCOUNT · 404
Ҳама бе сессия                                           401 UNAUTHENTICATED
```

Калидҳои cache: `['post', id]`, `['user', username, 'posts']`, `['feed']`.

## Tasks

Қисми 1, ҳамин шоха:

- [x] T1 — `toPostViews`, баъд push · AC: 005-AC10, 005-AC11, 005-AC12 · files: backend/src/modules/posts/posts.service.ts, backend/src/modules/posts/hashtags.ts, backend/tests/posts.test.ts
- [x] T2 — Сохтан ва дидани пост, hashtag · AC: 005-AC1, 005-AC2, 005-AC3, 005-AC4, 005-AC5, 005-AC6 · files: backend/src/modules/posts/posts.routes.ts, backend/src/modules/posts/posts.schema.ts, backend/src/modules/posts/posts.service.ts, backend/src/app.ts (танҳо пайваст), backend/tests/posts.test.ts
- [x] T3 — Таҳрир, нест кардан, рӯйхати постҳои профил, меҳмон · AC: 005-AC13, 005-AC14, 005-AC16, 005-AC17, 005-AC24, 005-AC25, 005-AC27 · files: ҳамон файлҳо
- [x] T4 — Саҳифаи пост: карусел, ҳолатҳо, мубодила, нест кардан · AC: 005-AC5, 005-AC6, 005-AC7, 005-AC8, 005-AC9, 005-AC15, 005-AC16, 005-AC17, 005-AC26, 005-AC28 · files: frontend/src/features/post/ (api.ts, post-page.tsx, carousel.tsx, share-button.tsx, delete-post.tsx, post.test.tsx), frontend/src/app/(site)/p/[id]/page.tsx, frontend/src/locales/{tg,ru,en}/post.json
- [x] T5 — Таби «Постҳо» · AC: 005-AC13, 005-AC14, 005-AC28 · files: frontend/src/features/post/post-grid.tsx, frontend/src/features/profile/profile-page.tsx (танҳо ҳамин таб)
- [x] T6 — Санҷиш дар браузер, README, далелҳо, матни PR · AC: 005-AC5, 005-AC8, 005-AC15, 005-AC28 · files: README.md, changes/005-posts/evidence.md

Қисми 2, шохаи нав аз `main` баъди merge-и қисми 1:

- [x] T7 — «Пости нав»: матн, ҳисобкунак, тартиб, нашр, аз нав · AC: 005-AC18, 005-AC19, 005-AC20, 005-AC21, 005-AC22, 005-AC28 · files: frontend/src/features/create/, frontend/src/features/post/post-form.tsx, frontend/src/features/post/use-post-files.ts
- [x] T8 — Экрани таҳрир · AC: 005-AC23, 005-AC24, 005-AC25, 005-AC26, 005-AC28 · files: frontend/src/features/post/edit-post-page.tsx, frontend/src/app/(site)/p/[id]/edit/page.tsx, frontend/src/features/post/edit-post.test.tsx
- [x] T9 — Санҷиш дар браузер бо сурат ва видеои ҳақиқӣ, далелҳо, матни PR-и дуюм · AC: 005-AC18, 005-AC22, 005-AC24, 005-AC28 · files: changes/005-posts/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 005-AC1 | T2 | тест `[005-AC1]` |
| 005-AC2 | T2 | тест `[005-AC2]`, ва ду пост, ки дар як лаҳза як файлро мегиранд |
| 005-AC3 | T2 | тест `[005-AC3]` |
| 005-AC4 | T2 | тест `[005-AC4]` |
| 005-AC5 | T2, T4, T6 | тест `[005-AC5]`; браузер |
| 005-AC6 | T2, T4 | тест `[005-AC6]` дар сервер ва сайт |
| 005-AC7 | T4 | тест `[005-AC7]` |
| 005-AC8 | T4, T6 | тест `[005-AC8]`; браузер |
| 005-AC9 | T4 | тест `[005-AC9]` |
| 005-AC10 | T1 | тест `[005-AC10]` |
| 005-AC11 | T1 | тест `[005-AC11]` |
| 005-AC12 | T1 | тест `[005-AC12]` |
| 005-AC13 | T3, T5 | тест `[005-AC13]` дар сервер ва сайт |
| 005-AC14 | T3, T5 | тест `[005-AC14]` дар сервер ва сайт |
| 005-AC15 | T4, T6 | тест `[005-AC15]`; браузер |
| 005-AC16 | T3, T4 | тест `[005-AC16]` дар сервер ва сайт |
| 005-AC17 | T3, T4 | тест `[005-AC17]` дар сервер ва сайт |
| 005-AC18 | T7, T9 | тест `[005-AC18]`; браузер |
| 005-AC19 | T7 | тест `[005-AC19]` |
| 005-AC20 | T7 | тест `[005-AC20]` |
| 005-AC21 | T7 | тест `[005-AC21]` |
| 005-AC22 | T7, T9 | тест `[005-AC22]`; браузер |
| 005-AC23 | T8 | тест `[005-AC23]` |
| 005-AC24 | T3, T8, T9 | тест `[005-AC24]` дар сервер ва сайт; браузер |
| 005-AC25 | T3, T8 | тест `[005-AC25]` дар сервер ва сайт |
| 005-AC26 | T4, T8 | тест `[005-AC26]` |
| 005-AC27 | T3 | тест `[005-AC27]`, ҳамаи панҷ роҳ |
| 005-AC28 | T4, T5, T6–T9 | тест `[005-AC28]`; браузер |

Must NOT:

- `backend/prisma`, `backend/src/modules/media`, `frontend/src/features/media` ва `frontend/src/shared/api/client.ts` нисбат ба `main` ягон фарқ надоранд.

## Risks

- **Бархӯрд бо 007, 010 ва 011** дар `app.ts` ва `profile-page.tsx`. Мо танҳо сатрҳои худро илова мекунем.
- **Мӯҳлат 26 декабр аст.** Агар вақт нарасад, ТЗ ба Ормон иҷозат медиҳад, ки иваз кардани файлҳоро дар таҳрир бардорад.
- **Safari ва телефони воқеӣ санҷида намешаванд.**

## Log
- 2026-12-24 — сохта шуд.
- 2026-12-24 — тасдиқи Муҳаммадалӣ («всё удверждаю»), якҷоя бо spec.
- 2026-12-24 — T1–T6 иҷро шуданд. ↔ T4 ва T5 дар як ҷуфти commit. ↔ Дар тестҳо танҳо сервери сохта (`fake-server.ts`) рӯйхати холии постҳоро илова гирифт, тестҳои 003 тағйир наёфтанд.
- 2026-12-24 — ↔ D4: агар сайт ҳангоми нест кардан 404 гирад, пост аллакай нест аст ва ин хато ҳисоб намешавад.
- 2026-12-24 — қисми 1 дар `main`; T7–T9 иҷро шуданд. Тестҳои мавҷуда тағйир наёфтанд.
- 2026-12-24 — ↔ `file-tile.tsx` аз `features/create/` ба `features/post/` кӯчид, чунки таҳрир низ онро истифода мебарад.
- 2026-12-24 — ↔ ғайр аз файлҳои план боз `file-list.tsx`, `send-error.ts` ва `with-post.tsx` пайдо шуданд, то сохтан ва таҳрир кодро такрор накунанд.
- 2026-12-24 — ↔ форма постро бо дархости алоҳида (`usePostToEdit`) як бор мегирад, то навсозии пинҳонӣ навиштаҳоро нест накунад.
- 2026-12-24 — 010 аз `main` якҷоя шуд (конфликт танҳо дар `post-page.tsx`).
- 2026-12-24 — ↔ Баъди 010: `readPage`, `makeCursor` ва `Page` аз `core/page.ts` гирифта мешаванд, нусхаи `posts.schema.ts` нест шуд (D7 дигар лозим нест). Рафтор ҳамон аст.
