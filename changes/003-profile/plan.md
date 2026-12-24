---
status: approved
change: "003"
spec: changes/003-profile/spec.md
created: 2026-12-24
---

# 003 — Plan

## Approach
The database already has every column we need, so there is no migration and no new package. The server gets three small modules: `users` (profile, editing, avatar, account deletion), `media` (photos only) and one function in `core/access`. The site gets one profile page for everybody at `/u/<username>`, a form at `/settings/profile`, two steps under `/welcome` and a delete form at `/settings/account`. Server first, then the site; every task starts with a failing test.

## Decisions
- D1 — One profile page, `/u/<username>`. The menu links straight to it, `/profile` only sends the user there. Why: one page to keep, and the link can be shared.
- D2 — A photo is saved in two steps: `POST /media` stores the file, `PUT /me/avatar` makes it the avatar. Why: 004 uses the same `POST /media` for posts. A file left between the steps is removed by the 24-hour cleaning of 004 (architecture, "Файлҳо").
- D3 — The browser makes the photo small with Canvas (WebP, or JPEG where WebP is missing), quality goes down until it is under 3 MB. Why: no package, and the location inside the photo is lost.
- D4 — The server reads the type from the first bytes of the file and sends it with `nosniff`. Why: a name or `Content-Type` can lie.
- D5 — `canViewContent` is written now in `core/access.ts`. Why: the phone of a private account needs it (AC14); 006 uses the same function.
- D6 — The rules of name, username and phone, `check` and `refuseTaken` move from `auth` to `core`. Why: registration and editing must have the same rules, and a module may not open the files of another one.
- D7 — `Form` and `Field` move to `shared/ui/form.tsx`, their texts to `form.json`. Why: the same reason on the site.
- D8 — The registration marks "just registered" in memory, the guard then opens `/welcome/photo?next=…`. Why: a user who opens `/register` later must still go to the main page (002-AC16).
- D9 — A photo is saved at once, not with the button of the form. Why: a failed photo must not block the text, and the other way round.

## Contracts
All answers use the shapes of `tz/architecture.md`, part 7. All routes need a user.

```ts
type Me = { id; fullName; username; email; phone; bio: string; birthDate: string | null /* YYYY-MM-DD */;
            phoneVisible: boolean; avatarUrl: string | null };
type Profile = { id; username; fullName; bio; avatarUrl: string | null; phone: string | null;
                 counts: { posts; followers; following }; isMe: boolean; isPrivate: boolean; canViewContent: boolean };
```

| Route | Body | Answer |
|---|---|---|
| `GET /me`, register, login | | `{ user: Me }` |
| `PATCH /me` | any of fullName, username, phone, bio, birthDate (`null` clears), phoneVisible | `{ user: Me }`; 400 fields; 409 `USERNAME_TAKEN`, `PHONE_TAKEN` |
| `DELETE /me` | `{ password }` | 204, cookie cleared; 400 `password: WRONG_PASSWORD` |
| `PUT /me/avatar` | `{ mediaId }` | `{ user: Me }`; 404 when the file is not mine or belongs to a post |
| `DELETE /me/avatar` | | `{ user: Me }` |
| `GET /users/:username` | | `{ profile: Profile }`; 404 |
| `POST /media?width&height` | bytes of the photo | 201 `{ media: { id, url } }`; 413 `FILE_TOO_LARGE`; 415 `FILE_TYPE` |
| `GET /media/:id` | | the file; 401 guest; 404 when it is nobody's avatar and not mine |

- `phone` is not null only when `phoneVisible` and `canViewContent`; the owner sees the same as the others.
- Cache keys: `['me']`, `['user', username]`.
- Bio length is counted after `\r\n` becomes `\n`, because forms send a new line as two characters.

## Files
Create: `backend/src/core/{access,check,user-rules}.ts`, `backend/src/modules/users/*`, `backend/src/modules/media/*`, `frontend/src/features/profile/*`, `frontend/src/features/media/*`, `frontend/src/features/welcome/*`, pages in `frontend/src/app/`, locales `form.json`, `profile.json`, `welcome.json`.
Modify: `backend/src/{app.ts,core/auth.ts,modules/auth/*}`, `frontend/src/{shared,shell,features/auth,test}`.

## Tasks
- [x] T1 — Common rules in `core`, `Me` with the new fields, `PATCH /me`, `suggestions` refused · AC: 003-AC7, 003-AC8, 003-AC9, 003-AC10, 003-AC12, 003-AC29 · files: backend/src/core/check.ts, backend/src/core/user-rules.ts, backend/src/core/auth.ts, backend/src/modules/auth/auth.routes.ts, backend/src/modules/auth/auth.rules.ts, backend/src/modules/users/me.routes.ts, backend/src/app.ts, backend/tests/users.test.ts
- [x] T2 — `GET /users/:username`, real numbers, phone and private data · AC: 003-AC1, 003-AC2, 003-AC3, 003-AC11, 003-AC13, 003-AC14, 003-AC15 · files: backend/src/core/access.ts, backend/src/modules/users/users.routes.ts, backend/src/modules/users/users.service.ts, backend/src/app.ts, backend/tests/users.test.ts
- [x] T3 — `POST /media` and `GET /media/:id` for photos, `PUT` and `DELETE /me/avatar` · AC: 003-AC18, 003-AC19, 003-AC20 · files: backend/src/modules/media/media.routes.ts, backend/src/modules/media/media.service.ts, backend/src/modules/users/me.routes.ts, backend/src/app.ts, backend/tests/media.test.ts
- [x] T4 — `DELETE /me` with everything of the user · AC: 003-AC24, 003-AC25 · files: backend/src/modules/users/me.routes.ts, backend/tests/users.test.ts
- [x] T5 — Profile page at `/u/<username>`, tabs, states, links of the menu, avatars with a photo, form parts in `shared` · AC: 003-AC1, 003-AC2, 003-AC3, 003-AC4, 003-AC5, 003-AC6, 003-AC14 · files: frontend/src/app/(site)/u/[username]/page.tsx, frontend/src/app/(site)/profile/page.tsx, frontend/src/features/profile/profile-page.tsx, frontend/src/shared/ui/avatar.tsx, frontend/src/shared/ui/form.tsx, frontend/src/shell/side-menu.tsx, frontend/src/shell/suggestions.tsx, frontend/src/shell/profile-icon.tsx, frontend/src/test/open-site.tsx, frontend/src/test/next-navigation.ts, frontend/src/features/profile/profile.test.tsx
- [x] T6 — `/settings/profile`: the form of the profile · AC: 003-AC7, 003-AC8, 003-AC9, 003-AC10, 003-AC11, 003-AC12, 003-AC13, 003-AC14, 003-AC28 · files: frontend/src/app/(site)/settings/profile/page.tsx, frontend/src/features/profile/edit-profile-page.tsx, frontend/src/features/profile/edit-profile.test.tsx
- [x] T7 — Photo: choose, make small, save, remove · AC: 003-AC16, 003-AC17, 003-AC19, 003-AC28 · files: frontend/src/features/media/make-small.ts, frontend/src/features/profile/photo-picker.tsx, frontend/src/shared/api/client.ts, frontend/src/features/profile/photo.test.tsx
- [x] T8 — `/welcome/photo` and `/welcome/friends` after the registration · AC: 003-AC21, 003-AC22, 003-AC23, 003-AC29 · files: frontend/src/app/welcome/photo/page.tsx, frontend/src/app/welcome/friends/page.tsx, frontend/src/features/welcome/welcome-pages.tsx, frontend/src/features/auth/guards.tsx, frontend/src/features/auth/use-me.ts, frontend/src/features/auth/next-path.ts, frontend/src/features/welcome/welcome.test.tsx
- [x] T9 — "Delete the account" in `/settings/account` · AC: 003-AC24, 003-AC25, 003-AC26, 003-AC28 · files: frontend/src/features/auth/account-page.tsx, frontend/src/features/auth/delete-account.tsx, frontend/src/features/auth/delete-account.test.tsx
- [x] T10 — Three languages, themes, 360 px, walk in the browser, README · AC: 003-AC16, 003-AC27 · files: frontend/src/locales/tg/profile.json, frontend/src/locales/ru/profile.json, frontend/src/locales/en/profile.json, README.md

## Coverage matrix
| AC | Task | Proven by |
|---|---|---|
| 003-AC1 | T2, T5 | tests `[003-AC1] …` on the server (pending request not counted) and on the page |
| 003-AC2 | T2, T5 | tests `[003-AC2] …`, capital letters in the link |
| 003-AC3 | T2, T5 | tests `[003-AC3] …` |
| 003-AC4 | T5 | test `[003-AC4] …`, my profile and another one |
| 003-AC5 | T5 | test `[003-AC5] …` |
| 003-AC6 | T5 | test `[003-AC6] …`, waiting and no answer |
| 003-AC7 | T1, T6 | tests `[003-AC7] …` |
| 003-AC8 | T1, T6 | tests `[003-AC8] …`, one row for every bad field |
| 003-AC9 | T1, T6 | tests `[003-AC9] …`, two requests at once |
| 003-AC10 | T1, T6 | tests `[003-AC10] …` |
| 003-AC11 | T2, T6 | tests `[003-AC11] …` |
| 003-AC12 | T1, T6 | tests `[003-AC12] …` |
| 003-AC13 | T2, T6 | tests `[003-AC13] …` |
| 003-AC14 | T2, T5, T6 | tests `[003-AC14] …`, stranger, pending and accepted follower |
| 003-AC15 | T2 | test `[003-AC15] …`, the exact list of fields |
| 003-AC16 | T7, T10 | test `[003-AC16] …` for the sizes; browser walk with a real big photo |
| 003-AC17 | T7 | tests `[003-AC17] …`: big, GIF renamed to PNG, broken |
| 003-AC18 | T3 | tests `[003-AC18] …`: 3 MB + 1 byte, HTML named as PNG |
| 003-AC19 | T3, T7 | tests `[003-AC19] …`, the old file is not in the database |
| 003-AC20 | T3 | test `[003-AC20] …`, a guest gets 401 |
| 003-AC21 | T8 | test `[003-AC21] …` |
| 003-AC22 | T8 | tests `[003-AC22] …`: wanted page, none, address of another site |
| 003-AC23 | T8 | test `[003-AC23] …` |
| 003-AC24 | T4, T9 | tests `[003-AC24] …`, every table is counted before and after |
| 003-AC25 | T4, T9 | tests `[003-AC25] …`, login still works after 5 wrong tries here |
| 003-AC26 | T9 | test `[003-AC26] …` |
| 003-AC27 | T10 | test of equal keys in the three languages; browser walk at 360 and 1280 px, light and dark |
| 003-AC28 | T6, T7, T9 | tests `[003-AC28] …`, the server does not answer |
| 003-AC29 | T1, T8 | tests `[003-AC29] …` |

## Risks
- Canvas does not exist in the test browser (jsdom): the test covers the rules, the real photo is checked in the browser.
- 004 changes the same `media` module: Муҳаммадалӣ starts from `main` after 003 is merged, or waits with the `media` files.
- 006 also needs `core/access`: Амрулло takes `canViewContent` from `main` after 003.
- `DELETE` with a body goes through the Next.js proxy: checked in the browser in T9.
- Two days are left: T1–T4 and T5–T9 are committed one by one, so the work can stop after any task.

## Log
- 2026-12-24 — created.
- 2026-12-24 — T1–T4 have one red and one green commit together, T5–T9 too: the tasks share their tests helpers.
- 2026-12-24 — File names differ from the list: `password.ts` moved to `core` (the deletion of the account needs it), the rules are in `users.rules.ts`, `core/media-url.ts` and `my-profile-page.tsx` are new, `refuseTaken` is in `core/user-rules.ts`.
- 2026-12-24 — Birthdays before 1900-01-01 are refused as invalid (our choice, the spec says only "wrong date").
- 2026-12-24 — Older tests changed because of this spec: 002-AC1 (more fields, first the photo step), 002-AC14 (two steps before the wanted page), 024-AC3, 024-AC10 and 024-AC12 (`/u/anna` instead of `/profile`), 024-AC11 ("Edit profile" works now), 025-AC2 (new addresses).
- 2026-12-24 — Walk in the browser on the built site (test database): registration with `?next=`, a 4.45 MB photo 4000x3000 became 1440x1080 WebP 0.14 MB, bad files, editing, old link 404, deletion; six pages at 360 px in light and dark without sideways scrolling; Tajik and Russian.
