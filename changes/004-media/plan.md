---
status: approved
change: "004"
spec: changes/004-media/spec.md
created: 2026-12-24
---

# 004 — Plan

## Approach

The server keeps the route of 003 (`POST /api/media`) and learns videos: it finds the kind by the first bytes and has one limit for each kind. `GET /api/media/:id` asks `canViewPost` for the file of a post and can send a part of a video. A small cleaner removes forgotten files. On the site a photo goes through `makeSmall` of 003 and a video through the new `makeVideo` (Mediabunny). One hook, `useUploadList`, keeps the list of files on "New post": it prepares and sends them one by one. 005 takes the ready ids from this hook. No table changes.

## Decisions

- D1 — Mediabunny 1.66.8 (MPL-2.0, already chosen in `architecture.md`, A-03). It is loaded only when the first video is chosen, so other pages stay light. Checked on 2026-12-24: our Chrome can make H.264 and AAC.
- D2 — Every video is made again as MP4 (H.264, AAC), long side up to 1280 px, about 2 Mbit/s: 30 seconds are about 8 MB. A ready MP4 is not copied, because an iPhone may put H.265 inside and other browsers would not play it. Small videos are not made bigger.
- D3 — The length is rounded to whole seconds: phones write 30.04 for a video of 30 seconds. 30 is allowed, 31 is not. The site and the server use the same rule.
- D4 — If the sound cannot be made again, the video is refused: a silent loss of the sound would break AC6.
- D5 — The server does not open the video. It checks the bytes and the limit itself; the length and the size in pixels are the numbers of the browser (`architecture.md`, part Files).
- D6 — Files are sent one by one. The free server has 512 MB of memory and one video is up to 15 MB.
- D7 — `api()` gets `signal` (to stop) and `timeLimit`. A file may take 5 minutes, because 15 MB on a slow phone does not fit into 60 seconds.
- D8 — A part of a video is read with `substring` in the database, not by loading the whole file. The storage of `data` is EXTERNAL since 001.
- D9 — The cleaner runs at the start and every hour in `server.ts`, not in `createApp`, so tests do not start it. An error is only written to the log. One `DELETE` checks and removes, so a file that has just got a post is safe.
- D10 — A removed file disappears from the screen; the copy on the server is removed by the cleaner. A new route for it is not needed.

## Contracts

```text
POST /api/media?width&height[&durationSec]   body = the file
  201 { media: { id, url } }
  400 VALIDATION_ERROR (size, length)   413 FILE_TOO_LARGE   415 FILE_TYPE   401
GET  /api/media/:id        200 the file, Accept-Ranges: bytes
  with Range: bytes=a-b    206 the part, Content-Range   416 a wrong part
  404 not mine to see or not there   401 guest
```

```ts
// backend/src/modules/media/media.cleaner.ts
removeForgottenFiles(db: PrismaClient, now?: Date): Promise<number>
startCleaner(db: PrismaClient): void

// frontend/src/features/media/
makeVideo(file: File, options: { signal: AbortSignal; onProgress: (part: number) => void }): Promise<SmallVideo>
type SmallVideo = { file: Blob; width: number; height: number; durationSec: number }

type UploadItem = {
  key: string; name: string; kind: 'photo' | 'video'; previewUrl: string;
  state: 'waiting' | 'preparing' | 'sending' | 'ready' | 'failed';
  progress: number;            // 0..1, videos only
  error?: string;              // code of the text in media.json
  media?: { id: string; url: string };   // when ready; 005 sends these ids
};
useUploadList(): { items: UploadItem[]; refused: { name: string; error: string }[]; isTooMany: boolean; add(files: File[]): void; remove(key: string): void; retry(key: string): void }
```

## Tasks

- [x] T1 — The server takes MP4 and refuses the rest; a video cannot be an avatar · AC: 004-AC12, 004-AC16 · files: backend/src/modules/media/media.routes.ts, backend/src/modules/media/media.service.ts, backend/tests/media.test.ts, backend/tests/support/people.ts
- [x] T2 — Who may see a file, and a part of a video · AC: 004-AC13, 004-AC14 · files: backend/src/modules/media/media.routes.ts, backend/src/modules/media/media.service.ts, backend/src/modules/media/range.ts, backend/tests/media.test.ts
- [x] T3 — The cleaner of forgotten files · AC: 004-AC15 · files: backend/src/modules/media/media.cleaner.ts, backend/src/server.ts, backend/tests/media.test.ts
- [x] T4 — Making a video small · AC: 004-AC6, 004-AC7, 004-AC8 · files: frontend/package.json, package-lock.json, frontend/src/features/media/make-video.ts, frontend/src/features/media/file-kind.ts, frontend/src/features/media/make-small.ts, frontend/src/features/media/make-video.test.ts
- [x] T5 — The list of files: one by one, stop, again · AC: 004-AC1, 004-AC2, 004-AC4, 004-AC5, 004-AC10, 004-AC11 · files: frontend/src/features/media/use-upload-list.ts, frontend/src/shared/api/client.ts, frontend/src/features/create/create.test.tsx
- [x] T6 — The screen "New post": choosing, states, player, three languages · AC: 004-AC1, 004-AC3, 004-AC9, 004-AC17 · files: frontend/src/features/create/create-page.tsx, frontend/src/features/create/file-tile.tsx, frontend/src/locales/tg/media.json, frontend/src/locales/ru/media.json, frontend/src/locales/en/media.json, frontend/src/features/create/create.test.tsx, frontend/src/shell/pages.test.tsx
- [x] T7 — Walk in the browser with real MP4, WebM and MOV files, README, evidence · AC: 004-AC6, 004-AC9, 004-AC17 · files: README.md, changes/004-media/evidence.md
- [ ] T8 — After the site is published (001, T11): 15 MB through Vercel · AC: 004-AC18 · files: changes/004-media/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 004-AC1 | T5, T6 | test `[004-AC1] chosen files keep their order and are sent one by one` |
| 004-AC2 | T5 | test `[004-AC2] only ten files are taken` |
| 004-AC3 | T6 | test `[004-AC3] every file shows its state` |
| 004-AC4 | T5 | test `[004-AC4] a removed file stops` |
| 004-AC5 | T5 | test `[004-AC5] a failed file can be sent again without a new conversion` |
| 004-AC6 | T4, T7 | test `[004-AC6] the video becomes a small MP4`; browser: real MP4, WebM and MOV |
| 004-AC7 | T4 | test `[004-AC7] long and heavy videos are refused before the conversion` |
| 004-AC8 | T4 | test `[004-AC8] a video that cannot be made small is refused` |
| 004-AC9 | T6, T7 | test `[004-AC9] a ready video has a player`; browser: moving forward and back |
| 004-AC10 | T5 | test `[004-AC10] a photo is made small like the photo of the profile` |
| 004-AC11 | T5 | test `[004-AC11] a wrong file is named with the reason, the others stay` |
| 004-AC12 | T1 | test `[004-AC12] the server looks at the bytes, the weight, the length and the size` |
| 004-AC13 | T2 | test `[004-AC13] who may open a file` |
| 004-AC14 | T2 | test `[004-AC14] a part of a video` |
| 004-AC15 | T3 | test `[004-AC15] only old files without a post and an avatar are removed` |
| 004-AC16 | T1 | test `[004-AC16] a video cannot be the photo of the profile` |
| 004-AC17 | T6, T7 | test `[004-AC17] the screen in ru and en`; browser: 360 px, light and dark |
| 004-AC18 | T8 | request on the published site, after 001 T11 |

Must NOT: the schema does not change (`git diff main -- backend/prisma` is empty); hidden posts are in `[004-AC13]`; the files of posts and avatars are in `[004-AC15]`.

## Risks

- **Making a video small may be slow on weak phones.** The percent is visible and the file can be removed. If it does not work by December 25, the TZ allows only MP4 up to 15 MB without the conversion (Q-134). Only Ormon decides that.
- **Safari and real phones are not checked here.** Only Chrome is.
- **The database has 1 GB**, about 100 videos. The cleaner removes only forgotten files.
- **T8 stays open until the site is published**, so 004 is merged without AC18.
- **The branch has the number 001**, so the plugin looks at the plan of 001 and not at this one. The approval of this plan is awaited by hand.

## Log
- 2026-12-24 — created.
- 2026-12-24 — T1–T3 have one red and one green commit together, T4–T6 too: they share the test helpers (`src/test/fake-video.ts` is new).
- 2026-12-24 — Not in the plan: `frontend/next.config.ts` and `proxy.test.ts`. Next.js let only 10 MB through; the walk in the browser found it, now the limit is 16 MB.
- 2026-12-24 — An older test changed because of this spec: 024-AC11, the button on "New post" works now.
- 2026-12-24 — Review: D9 changed. The cleaner locks the free files and checks again before `DELETE`, because one `DELETE` could remove a photo that becomes an avatar at that moment. The list keeps all chosen files in one line, so a refused file gives its place to the next one.
