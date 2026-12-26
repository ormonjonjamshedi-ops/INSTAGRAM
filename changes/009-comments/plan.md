---
status: approved
change: "009"
spec: changes/009-comments/spec.md
created: 2026-12-24
---

# 009 — План: коммент ва ҷавобҳо

## Approach

Ҷадвалҳои `Comment` ва `CommentLike` аз 001 ҳастанд, пас migration ва китобхонаи нав лозим нест. Дар сервер модули нави `comments` сохта мешавад, ҳуқуқро он аз `core/access` мепурсад. Дар сайт папкаи нави `features/comments` пайдо мешавад, ва саҳифаи пост танҳо як компоненти онро мегузорад. Ҳама дар як шоха ва як PR, вале сервер аввал push мешавад.

## Decisions

- D1 — Хондан бо `canViewPost`, навиштан, ҷавоб ва like бо `canReactToPost`. Агар корбар постро бинад, вале ҳуқуқи амал надошта бошад, `403`; агар набинад, `404`, мисли пости нестбуда (architecture, қисми 7).
- D2 — Рӯйхати комментҳои асосӣ `canReact`-ро ҳам медиҳад. Сайт аз рӯи он форма ва тугмаҳоро нишон медиҳад ё не (AC15). `PostView` тағйир намеёбад.
- D3 — `parentId` метавонад `id`-и ҷавоб бошад. Сервер худаш комменти асосиро меёбад, пас сатҳи дуюм дар база пайдо намешавад (AC3).
- D4 — Тартиб аз рӯи шумораи like аст, вале `cursor`-и умумӣ танҳо сана ва `id` дорад. `core/page.ts`-ро иваз намекунем: модул пеш аз `cursor`-и он шумораи like-ро мегузорад, масалан `3.<cursor>`. Ҷой бо се қимат муайян аст, пас коммент, ки дар он қисм тамом шуд, метавонад нест шавад ва рӯйхат хато намедиҳад (AC7).
- D5 — Prisma аз рӯи шумораи like тартиб дода метавонад, вале филтр карда наметавонад. Барои ҳамин сервер `id`, сана ва шумораи like-и ҳамаи комментҳои асосии постро мегирад ва 10-тои навбатиро интихоб мекунад; матн ва нависандаро танҳо барои ҳамин 10-то мехонад. Барои андозаи лоиҳа (Q-095) ин кофист ва аз SQL-и дастӣ фаҳмотар аст.
- D6 — Ҷавобҳо тартиби муқаррарӣ доранд (сана, `id`), барои онҳо `readPage` ва `makeCursor` бе тағйир истифода мешаванд.
- D7 — `DELETE /comments/:id/like` ҳуқуқро намесанҷад ва ҳамеша `204` медиҳад, мисли захира (010, D5). `DELETE /comments/:id` аввал мепурсад, ки корбар нависанда ё соҳиби пост аст ё не; ба дигарон `403` ё, агар пост пинҳон бошад, `404`.
- D8 — Агар пост ё коммент маҳз дар лаҳзаи навиштан ё like нест шавад, база хатои `P2003` медиҳад ва сервер онро ба `404` мегардонад.
- D9 — Сайт ҷавоби серверро интизор мешавад, баъд рӯйхати дар хотира бударо иваз мекунад: комменти нав дар аввал, ҷавоб дар охир, like ва нест кардан дар ҷойи худ. Такрорҳо аз рӯи `id` гирифта мешаванд (AC7). `["post", id]` ва `["feed"]` аз нав пурсида мешаванд, чунки шумора иваз шуд.
- D10 — Тугмаи «Ҷавоб» рӯйхати ҷавобҳоро ҳам мекушояд, то ҷавоби нав дар ҷойи худ намоён шавад.
- D11 — Ҷавоби `404` ҳангоми нест кардан дар сайт муваффақият аст, мисли пост: ҷавоби аввал метавонист дар роҳ гум шавад.

## Contracts

```ts
type CommentView = {
  id: string;
  parentId: string | null; // null = комменти асосӣ
  author: { id: string; username: string; fullName: string; avatarUrl: string | null };
  text: string;
  createdAt: string;
  counts: { likes: number; replies: number };
  viewer: { liked: boolean; canDelete: boolean };
};

// backend/src/modules/comments/comments.service.ts
listComments(db, viewerId, postId, page): Promise<{ items: CommentView[]; nextCursor: string | null; canReact: boolean }>
listReplies(db, viewerId, commentId, page): Promise<{ items: CommentView[]; nextCursor: string | null }>
addComment(db, myId, postId, { text, parentId? }): Promise<CommentView>
deleteComment(db, myId, commentId): Promise<void>
likeComment(db, myId, commentId): Promise<void>
unlikeComment(db, myId, commentId): Promise<void>

// frontend/src/features/comments/comments.tsx
Comments({ post }: { post: PostView })
```

```text
GET    /api/posts/:id/comments?cursor&limit    200 { items, nextCursor, canReact }   400 · 404
POST   /api/posts/:id/comments                 201 { comment }   400 VALIDATION_ERROR · 403 FORBIDDEN · 404
GET    /api/comments/:id/replies?cursor&limit  200 { items, nextCursor }   400 · 404
DELETE /api/comments/:id                       204 · 403 · 404
PUT    /api/comments/:id/like                  204 · 403 · 404
DELETE /api/comments/:id/like                  204
Ҳама бе сессия                                 401 UNAUTHENTICATED
```

## Files

- **Нав:** `backend/src/modules/comments/comments.routes.ts`, `comments.schema.ts`, `comments.service.ts`, `backend/tests/comments.test.ts`, `frontend/src/features/comments/api.ts`, `comments.tsx`, `comment-item.tsx`, `comment-form.tsx`, `replies.tsx`, `comments.test.tsx`, `frontend/src/features/post/count-letters.ts`, `frontend/src/locales/{tg,ru,en}/comments.json`, `tz/changes/CR-008.md`.
- **Тағйир:** `backend/src/app.ts` (танҳо пайваст), `frontend/src/features/post/post-page.tsx` (танҳо `<Comments>`), `frontend/src/features/post/post-form.tsx` (ҳисоби аломатҳо ба файли худ мегузарад), `frontend/src/test/fake-server.ts` (рӯйхати холии комментҳо), `README.md`.
- **Аз 005:** commit-и `2ebd78a` (танҳо ҳуҷҷат: видеои воқеии телефон) ба ин шоха мегузарад, чунки он баъди merge push шуд.

## Tasks

- [x] T1 — Навиштан, ҷавоб ва рӯйхатҳо дар сервер · AC: 009-AC1, 009-AC2, 009-AC3, 009-AC4, 009-AC5, 009-AC6, 009-AC7, 009-AC14, 009-AC15, 009-AC17, 009-AC18 · files: backend/src/modules/comments/, backend/src/app.ts, backend/tests/comments.test.ts
- [x] T2 — Like ва нест кардан дар сервер, push-и аввал · AC: 009-AC8, 009-AC10, 009-AC11, 009-AC12, 009-AC13, 009-AC14, 009-AC15, 009-AC16, 009-AC17 · files: backend/src/modules/comments/, backend/tests/comments.test.ts
- [x] T3 — Рӯйхати комментҳо ва ҷавобҳо дар саҳифаи пост · AC: 009-AC5, 009-AC6, 009-AC7, 009-AC8, 009-AC9, 009-AC15, 009-AC22 · files: frontend/src/features/comments/, frontend/src/features/post/post-page.tsx, frontend/src/locales/, frontend/src/test/fake-server.ts
- [x] T4 — Форма ва ҷавоб додан · AC: 009-AC3, 009-AC4, 009-AC8, 009-AC19, 009-AC20, 009-AC21, 009-AC22 · files: frontend/src/features/comments/, frontend/src/features/post/count-letters.ts, frontend/src/features/post/post-form.tsx, frontend/src/locales/
- [x] T5 — Like ва нест кардан дар экран · AC: 009-AC8, 009-AC10, 009-AC11, 009-AC13, 009-AC21, 009-AC22 · files: frontend/src/features/comments/, frontend/src/locales/
- [x] T6 — Санҷиш дар браузер бо се корбар, ревю, далелҳо, README, CR-008 ва матни PR · AC: 009-AC5, 009-AC6, 009-AC11, 009-AC15, 009-AC22 · files: README.md, tz/changes/CR-008.md, changes/009-comments/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 009-AC1 | T1 | тест `[009-AC1] a comment is kept, spaces around it are cut, lines stay` |
| 009-AC2 | T1 | тест `[009-AC2] empty, only spaces and 501 letters are refused, 500 are fine` |
| 009-AC3 | T1, T4 | тест `[009-AC3] a reply to a reply stands under the same comment` дар сервер ва сайт |
| 009-AC4 | T1, T4 | тест `[009-AC4] a missing comment, a comment of another post, a comment deleted at this moment` |
| 009-AC5 | T1, T3, T6 | тест `[009-AC5] most liked first, then the newest, ten at a time` дар сервер ва сайт; браузер |
| 009-AC6 | T1, T3, T6 | тест `[009-AC6] replies are hidden, then oldest first, ten at a time` дар сервер ва сайт; браузер |
| 009-AC7 | T1, T3 | тест `[009-AC7] the last comment of a part was deleted or liked`; дар сайт: такрор нест |
| 009-AC8 | T2, T3, T4, T5 | тест `[009-AC8] the number counts replies too and changes after writing and deleting` |
| 009-AC9 | T3 | тест `[009-AC9] loading, empty, error with a retry, the post stays` |
| 009-AC10 | T2, T5 | тест `[009-AC10] one like of one person, also with two requests at once` дар сервер ва сайт |
| 009-AC11 | T2, T5, T6 | тест `[009-AC11] the writer and the owner of the post delete, after a question`; браузер |
| 009-AC12 | T2 | тест `[009-AC12] replies and likes leave with the comment, a deleted reply takes nothing` |
| 009-AC13 | T2, T5 | тест `[009-AC13] others get 403 and no button` |
| 009-AC14 | T1, T2 | тест `[009-AC14] a hidden and a missing post give the same answer` |
| 009-AC15 | T1, T2, T3, T6 | тест `[009-AC15] a save allows reading only` дар сервер ва сайт; браузер |
| 009-AC16 | T2 | тест `[009-AC16] I can always remove my own comment and my own like` |
| 009-AC17 | T1, T2 | тест `[009-AC17] a guest gets 401 everywhere`, ҳамаи шаш роҳ |
| 009-AC18 | T1 | тест `[009-AC18] no email, phone or birthday of the writer` |
| 009-AC19 | T4 | тест `[009-AC19] the counter, empty and too long texts are not sent` |
| 009-AC20 | T4 | тест `[009-AC20] the new comment is first, the new reply is last, a second press sends nothing` |
| 009-AC21 | T4, T5 | тест `[009-AC21] an error keeps the text and the old state` |
| 009-AC22 | T3, T4, T5, T6 | `locales.test.ts`; тест `[009-AC22]`; браузер дар 360 px, равшан ва торик |

Must NOT:

- `git diff origin/main` барои `backend/prisma`, `backend/src/core`, `backend/src/modules/media`, `frontend/src/features/media` ва `frontend/src/shared` холӣ аст.
- Ҳамаи тестҳои `[005-…]` ва `[010-…]` бе тағйир мегузаранд.

## Risks

- **008 (Амрулло) ҳамзамон `post-page.tsx`-ро иваз мекунад.** Мо танҳо як сатр илова мекунем. Like ба коммент дар 009 аст, ба Амрулло мегӯем, ки онро дубора насозад.
- **011 истиснои репостро ба `core/access` илова мекунад.** Код тағйир намехоҳад: репостбин худкор ҳуқуқи коммент мегирад.
- **Коммент ду бор навишта шуда метавонад**, агар ҷавоби сервер дар роҳ гум шавад ва корбар аз нав фиристад. Паём инро мегӯяд (AC21). Ҳифзи пурра майдони нав дар база мехоҳад, ки манъ аст.
- **Мӯҳлат 26 декабр.** Сервер аввал тайёр мешавад, то 022 (додаҳои намоишӣ) ва 008 интизор нашаванд.

## Log
- 2026-12-24 — сохта шуд. Тасдиқ нашудааст.
- 2026-12-24 — тасдиқи Муҳаммадалӣ («утверждаю»), spec ва план якҷоя.
- 2026-12-24 — T1–T6 иҷро шуданд. ↔ T3–T5 дар як ҷуфти commit, `thread.tsx` ва `list-frame.tsx` ба ҷойи `replies.tsx`.
- 2026-12-24 — commit-и `2ebd78a` аз 005 бо PR 4 ба `main` расид, дар ин шоха дигар лозим нест.
- 2026-12-24 — бо хоҳиши Муҳаммадалӣ намуди «Таҳрир», «Нест кардан» ва саволи тасдиқ беҳтар шуд: `owner-actions.tsx` ба ҷойи `delete-post.tsx`, `delete-question.tsx` барои пост ва коммент умумӣ аст.
- 2026-12-25 — ислоҳ баъди ревюи Ормон, шохаи `fix/2026-12-25-comments-loading`: like, ҷавоб ва нест кардан боркунии аввалини рӯйхатро дигар қатъ намекунанд (`loadStopped` дар `api.ts`).
- 2026-12-25 — бо қарори Ормон (CR-011) намуди Instagram, шохаи `fix/2026-12-25-instagram-look`: дили сурх (`heart-button.tsx`, барои пост ва коммент), ном ва матн дар як сатр, вақти кӯтоҳ (`short-time.ts`), «Нест кардан» дар дохили «…» (`comment-menu.tsx`), майдони яксатра, ҳисобкунак аз 450 аломат. ↔ Тестҳои AC5, AC6, AC11, AC19, AC22 бо матнҳои нав мувофиқ шуданд.
- 2026-12-25 — бо хоҳиши Муҳаммадалӣ (CR-013), шохаи `work/2026-12-25-009-comments-window`: дар лента комментҳо дар равзана кушода мешаванд (`comments-window.tsx`), рӯйхат барои саҳифа ва равзана умумӣ аст (`comment-list.tsx`), `full-dialog.tsx` аз `stories` ба `shared/ui` гузашт. ↔ Тести 007-AC9: ба ҷойи линк тугма.
- 2026-12-25 — бо хоҳиши Муҳаммадалӣ ва скриншоти ӯ (CR-020), шохаи `work/2026-12-25-009-reel-comments`: комментҳои Reels дар лавҳаи торик бо видеои хурд дар боло (`reel-comments.tsx`, `reel-comment-form.tsx`, `reel-look.ts`). Мантиқи форма ба `use-comment-draft.ts` гузашт, `CommentsWindow` дигар танҳо барои лента аст.
- 2026-12-25 — бо хоҳиши Муҳаммадалӣ (CR-022), шохаи `work/2026-12-25-009-comment-photo`: сурат дар коммент (AC23–AC25). Миграцияи `20261225210000_comment_photo`, `canViewComment()` дар `core/access.ts`, `comment-photo.tsx`, сурат дар `use-comment-draft.ts`. ↔ «Must NOT» дар бораи `backend/prisma`, `core` ва `media` барои ин қисм бо CR-022 иваз мешавад. Тестҳои AC1, AC4 ва 017-AC17 бо майдони нави `photo` мувофиқ шуданд.
