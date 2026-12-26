---
status: approved
change: "012"
spec: changes/012-stories/spec.md
created: 2026-12-25
---

# 012 — План: Stories

## Approach

Ду PR. Аввал PR-и хурд: танҳо migration бо ду ҷадвал, то Ормон 013-ро аз болои он созад. Баъд PR-и дуюм: модули серверии `stories`, ҳуқуқ, файлҳо ва экранҳо.

Файли story ҳамон роҳи пост ва сурати профилро меравад: `POST /api/media`, баъд `POST /api/stories`. Фишурдани сурат ва видео, рӯйхати 10-тоӣ ва саволи нест кардан аллакай ҳастанд ва дубора навишта намешаванд.

## Decisions

- D1 — Ҷадвали `Story` ба `Media` ишора мекунад (`mediaId`, ягона), на баръакс. Пас ҷадвали `Media` тағйир намеёбад ва як файл ду story шуда наметавонад (AC4).
- D2 — Story бо нест кардани сатри `Media`-и он нест мешавад. База бо `onDelete: Cascade` худаш файл, story ва тамошоро якҷоя мебарад (AC18). Бо аккаунт ҳам ҳамин тавр (AC20).
- D3 — «24 соат» дар база ҷадвал ё ҳолат надорад: ҳар дархост `createdAt`-ро бо соати сервер муқоиса мекунад. Кори ҷадвалдор (cron) лозим нест, ва хоби сервери Render ба он халал намерасонад (AC14).
- D4 — Ҳуқуқ танҳо дар `core/access.ts`: `visibleStories(viewerId, now)` барои рӯйхатҳо ва `canViewStory(db, viewerId, storyId, now)` барои як story. Шарт: ман соҳибам, ё story фаъол аст ва `author: openTo(viewerId)` (AC14, AC24–AC27).
- D5 — `findFile` дар модули `media` барои файли story ҳамон `canViewStory`-ро мепурсад. Браузер файлро нигоҳ медорад, вале ҳар бор мепурсад (`no-cache`), пас ҳуқуқи нав дарҳол кор мекунад (AC26).
- D6 — Шарти «файл бекор аст» дар се ҷой `story: null` мегирад: тозакунӣ (AC17), файлҳои пост ва сурати профил. Бе ин соҳиб файли story-ро сурати профил карда, бо ивази он story-ро нест мекард. Ҳангоми нашр сатри корбар ва файл қулф мешаванд, мисли пост (AC4).
- D7 — Тамошо бо `PUT /stories/:id/view` навишта мешавад, вақте файл дар экран намоён шуд. Такрор хато намедиҳад, барои соҳиб чизе навишта намешавад (AC21).
- D8 — Шумораи тамошо дар ҷавоб танҳо барои соҳиб ҳаст, барои дигарон майдон `null` аст (AC23).
- D9 — Тамошогар қабати пурраэкран (`<dialog>`) дар болои саҳифа аст, суроғаи алоҳида надорад. Архив саҳифаи `/stories/archive` дорад.
- D10 — Китобхонаи нав лозим нест.

## Database

`backend/prisma/migrations/20261225120000_stories/migration.sql`, аз `schema.prisma` сохта мешавад:

```prisma
model Story {
  id        String   @id @default(uuid())
  authorId  String
  mediaId   String   @unique
  createdAt DateTime @default(now())
  author    User     @relation(fields: [authorId], references: [id], onDelete: Cascade)
  media     Media    @relation(fields: [mediaId], references: [id], onDelete: Cascade)

  views StoryView[]

  @@index([authorId, createdAt])
}

model StoryView {
  storyId   String
  userId    String
  createdAt DateTime @default(now())
  story     Story    @relation(fields: [storyId], references: [id], onDelete: Cascade)
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@id([storyId, userId])
  @@index([storyId, createdAt])
  @@index([userId])
}
```

Дар `User` ва `Media` танҳо сатрҳои пайвасти Prisma илова мешаванд (`stories`, `storyViews`, `story`), сутуни нав дар база нест.

Санҷиши пешакӣ, 2026-12-25, дар нусхаи алоҳида, на дар репозиторий: SQL танҳо `CREATE TABLE`, `CREATE INDEX` ва `ADD CONSTRAINT`-и ин ду ҷадвалро дорад; баъди `init` бо як корбари мавҷуда гузашт ва корбар монд; фарқ бо `schema.prisma` нест; нест кардани `Media` story ва тамошоро бурд; ҳамаи 289 тести сервер гузаштанд.

## Contracts

```ts
// backend/src/core/access.ts
visibleStories(viewerId: string, now?: Date): Prisma.StoryWhereInput
canViewStory(db, viewerId: string, storyId: string, now?: Date): Promise<boolean>

type StoryView = {
  id: string;
  media: { id: string; kind: "IMAGE" | "VIDEO"; url: string; width: number; height: number };
  createdAt: string;
  isSeen: boolean;
  viewCount: number | null;          // танҳо барои соҳиб
};
type StoryGroup = { author: UserCard; isMe: boolean; hasUnseen: boolean; stories: StoryView[] };
```

```text
POST   /api/stories                    { mediaId }  201 { story }          400 VALIDATION_ERROR
GET    /api/stories                    200 { items: StoryGroup[] }         қатор: худам ва обунаҳо
GET    /api/users/:username/stories    200 { group: StoryGroup | null }    404 танҳо барои номи нестбуда
PUT    /api/stories/:id/view           204                                 404 NOT_FOUND
GET    /api/stories/:id/viewers        200 { items: UserCard[], nextCursor }   404 барои дигарон
DELETE /api/stories/:id                204                                 404 барои дигарон
GET    /api/me/stories/archive         200 { items: StoryView[], nextCursor }
Ҳама бе сессия                         401 UNAUTHENTICATED
```

`/users/:username/stories` барои аккаунти пӯшида ва барои касе, ки story надорад, ҷавоби якхела медиҳад: `null`. Нест кардани story-и каси дигар ҳам 404 медиҳад, ҳатто агар он намоён бошад.

## Files

**PR 1 (migration):** `backend/prisma/schema.prisma`, `backend/prisma/migrations/20261225120000_stories/migration.sql`, `backend/tests/database.test.ts`, `changes/012-stories/{spec,plan}.md`, `tz/changes/CR-012.md`, `tz/features.md`.

**PR 2 (функсия):**
- **Нав:** `backend/src/modules/stories/{stories.routes,stories.schema,stories.service}.ts`, `backend/tests/stories.test.ts`, `frontend/src/features/stories/` (`api.ts`, `story-row.tsx`, `story-ring.tsx`, `story-viewer.tsx`, `new-story.tsx`, `viewers-list.tsx`, `archive-page.tsx`, `stories.test.tsx`), `frontend/src/app/(site)/stories/archive/page.tsx`, `frontend/src/locales/{tg,ru,en}/stories.json`.
- **Тағйир:** `backend/src/app.ts`, `backend/src/core/access.ts`, `backend/src/modules/media/{media.service,media.cleaner}.ts`, `backend/src/modules/posts/posts.service.ts` ва `backend/src/modules/users/users.service.ts` (дар ҳар кадом як шарт, D6), `frontend/src/shell/home-page.tsx`, `frontend/src/features/profile/profile-page.tsx`, `frontend/src/test/fake-server.ts`, `README.md`.

## Tasks

**PR 1, шохаи `work/2026-12-25-012-stories-db`**
- [x] T1 — Ҷадвалҳо, migration ва тести он · AC: 012-AC18, 012-AC20 (қисми база) · files: backend/prisma/, backend/tests/database.test.ts

**PR 2, шохаи `work/2026-12-25-012-stories`**
- [x] T2 — Ҳуқуқ ва файл: `core/access.ts`, модули `media`, тозакунӣ, D6 · AC: 012-AC4, 012-AC14, 012-AC17, 012-AC24, 012-AC26, 012-AC27 · files: backend/src/core/access.ts, backend/src/modules/media/, backend/src/modules/posts/posts.service.ts, backend/src/modules/users/users.service.ts
- [x] T3 — Нашр, қатор, story-ҳои профил ва нест кардан дар сервер · AC: 012-AC1, 012-AC2, 012-AC4, 012-AC5, 012-AC6, 012-AC7, 012-AC18, 012-AC19, 012-AC20, 012-AC25, 012-AC28 · files: backend/src/modules/stories/, backend/src/app.ts
- [x] T4 — Тамошо, рӯйхати он ва архив дар сервер · AC: 012-AC15, 012-AC16, 012-AC21, 012-AC22, 012-AC23, 012-AC28 · files: backend/src/modules/stories/
- [x] T5 — Қатор дар «Асосӣ» ва гузоштани story · AC: 012-AC1, 012-AC2, 012-AC3, 012-AC6, 012-AC7, 012-AC9 · files: frontend/src/features/stories/, frontend/src/shell/home-page.tsx
- [x] T6 — Тамошогар · AC: 012-AC10, 012-AC11, 012-AC12, 012-AC13, 012-AC18, 012-AC19, 012-AC21, 012-AC22, 012-AC23 · files: frontend/src/features/stories/
- [x] T7 — Доира дар профил ва саҳифаи архив · AC: 012-AC8, 012-AC15, 012-AC16 · files: frontend/src/features/profile/profile-page.tsx, frontend/src/features/stories/archive-page.tsx, frontend/src/app/(site)/stories/archive/
- [x] T8 — Браузер, забонҳо, далелҳо, README, матни PR · AC: 012-AC11, 012-AC12, 012-AC29 · files: README.md, changes/012-stories/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 012-AC1 | T3, T5, T8 | тест `[012-AC1] a photo becomes a story and is shown at once` дар сервер ва сайт; браузер |
| 012-AC2 | T3, T5 | тест `[012-AC2] a wrong file is refused with the reason`; қоидаҳои `media` (004) |
| 012-AC3 | T5 | тест `[012-AC3] after an error the file stays, a second press makes no second story` |
| 012-AC4 | T2, T3 | тест `[012-AC4] a file of another person, of a post, of an avatar or of a story is refused`, ва баръакс |
| 012-AC5 | T3 | тест `[012-AC5] a new story keeps the old ones` |
| 012-AC6 | T3, T5 | тест `[012-AC6] me first, then only the people I follow` дар сервер ва сайт |
| 012-AC7 | T3, T5 | тест `[012-AC7] unseen first, then the newest; the ring has a text` |
| 012-AC8 | T7 | тест `[012-AC8] the profile photo has a ring and opens the stories` |
| 012-AC9 | T5 | тест `[012-AC9] loading, empty, error; the feed still works` |
| 012-AC10 | T6 | тест `[012-AC10] opens at the first unseen story, old to new` |
| 012-AC11 | T6, T8 | тест `[012-AC11] five seconds, then the next story and the next person`; браузер бо видеои воқеӣ |
| 012-AC12 | T6, T8 | тест `[012-AC12] buttons and keys: next, back, pause, close, sound`; браузер |
| 012-AC13 | T6 | тест `[012-AC13] a broken file can be tried again or skipped` |
| 012-AC14 | T2 | тест `[012-AC14] after 24 hours only the owner gets the story and its file` |
| 012-AC15 | T4, T7 | тест `[012-AC15] the archive, new first, ten at a time` дар сервер ва сайт |
| 012-AC16 | T4, T7 | тест `[012-AC16] nobody else has the archive or its button` |
| 012-AC17 | T2 | тест `[012-AC17] the cleaner keeps the file of a story, also in the archive` |
| 012-AC18 | T1, T3, T6 | тест `[012-AC18] deleting asks first and removes the file and the views` дар база, сервер ва сайт |
| 012-AC19 | T3, T6 | тест `[012-AC19] another person cannot delete and has no button` |
| 012-AC20 | T1, T3 | тест `[012-AC20] with the account go its stories, files and views` |
| 012-AC21 | T4, T6 | тест `[012-AC21] one person counts once, the owner does not count` |
| 012-AC22 | T4, T6 | тест `[012-AC22] the owner sees who watched, ten at a time` |
| 012-AC23 | T4, T6 | тест `[012-AC23] others get no list and no number` |
| 012-AC24 | T2 | тест `[012-AC24] a private account: only accepted followers` |
| 012-AC25 | T3 | тест `[012-AC25] an open account: a stranger sees it in the profile, not in the row` |
| 012-AC26 | T2 | тест `[012-AC26] a closed account or an ended follow hides the story and the file at once` |
| 012-AC27 | T2 | тест `[012-AC27] hidden, old and deleted give the same answer` |
| 012-AC28 | T3, T4 | тест `[012-AC28] a guest gets 401 everywhere` |
| 012-AC29 | T8 | `locales.test.ts`; браузер дар 360 px ва 1280 px, равшан ва торик |

Must NOT:

- Фарқи `20261223000000_init` нисбат ба `main` холӣ аст.
- Тести `[012-AC22]` калидҳои ҷавобро пурра месанҷад: танҳо `id`, `username`, `fullName`, `avatarUrl`.
- Тестҳои 003, 004, 005 ва 007 бе тағйир мегузаранд.

## Risks

- **Вақт.** Имтиҳон 26 декабр аст. Навбат: PR 1, баъд T2, T3, T5, T6. Агар вақт нарасад, архив (T7) ва рӯйхати тамошо (қисми T4) дар охир мемонанд, ва ман инро ошкоро мегӯям.
- **Навбати migration.** Migration-и 013 бояд баъди `20261225120000_stories` номгузорӣ шавад.
- **Ҷои база.** База 1 ГБ аст ва архив файлҳоро намепартояд. Барои намоиш мерасад, вале видеоҳои зиёд онро пур мекунанд.
- **Render худкор нашр намекунад.** Баъди merge касе бояд «Manual Deploy»-ро пахш кунад, migration ҳангоми оғози сервер иҷро мешавад.

## Log
- 2026-12-25 — сохта шуд, аз рӯи `main` 053d376. Тасдиқ нашудааст.
- 2026-12-25 — тасдиқи Муҳаммадалӣ («Утверждаю»), spec ва план якҷоя.
- 2026-12-25 — T1 иҷро шуд: `Story`, `StoryView`, migration ва се тест.
- 2026-12-25 — T2–T8 иҷро шуданд. PR 1 дар `main` аст (PR 8). ↔ Дар сайт файлҳои иловагӣ: `story-screen.tsx` (як story-и кушода), `full-dialog.tsx`, `profile-photo.tsx`. ↔ `useList`-и `follow/api.ts` ва `StateText`-и `post/file-tile.tsx` export шуданд. ↔ `pages.test.tsx` `[024-AC11]`: тугмаи «Story-и шумо» акнун кор мекунад; `routes.test.tsx` `[025-AC2]`: суроғаи `/stories/archive` илова шуд.
- 2026-12-25 — рақами CR иваз шуд: CR-010 → CR-012 (CR-010 рақами паёмҳо аст). Ормон онро тасдиқ кард, 2026-12-25.
- 2026-12-25 — бо хоҳиши Муҳаммадалӣ доираи story-и нав ранга шуд, бо рангҳои логотип (AC7, AC8), story-и фаъоли худам ҳам. [CR-017](../../tz/changes/CR-017.md) — тасдиқи Ормон, 2026-12-25.
- 2026-12-25 — AC30: `story-reply.tsx`, аз роҳи мавҷудаи паёмҳо (`openConversation`, `sendMessage`). Сервер ва база тағйир намеёбанд.
- 2026-12-25 — AC31–AC33 (CR-023): миграцияи `20261225220000_story_reactions` (`MessageKind.STORY`, `Message.storyId`, `StoryView.likedAt`); `PUT/DELETE /stories/:id/like`; `findStories` дар `stories.service` барои паёмҳо; дар сайт `story-footer.tsx`, `story-look.tsx`, равзанаи мубодилаи Reels барои story ҳам.
