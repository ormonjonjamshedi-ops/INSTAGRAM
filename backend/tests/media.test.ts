import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { removeForgottenFiles, startCleaner } from '../src/modules/media/media.cleaner.js';
import { app, db, mp4, newUser, png, setAvatar, upload, uploadVideo, type TestUser } from './support/people.js';

const LIMIT = 3 * 1024 * 1024;
let anna: TestUser;
let bobur: TestUser;

beforeEach(async () => {
  await db.user.deleteMany();
  anna = await newUser('anna');
  bobur = await newUser('bobur');
});

describe('upload', () => {
  it.each([
    ['image/png', png()],
    ['image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])],
    ['image/webp', Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')])],
  ])('[003-AC18] %s is found by its bytes, not by its name', async (type, file) => {
    const { body } = await upload(anna, file, 'text/plain').expect(201);
    const got = await anna.get(body.media.url).expect(200);
    expect(got.headers['content-type']).toBe(type);
    expect(got.headers['x-content-type-options']).toBe('nosniff');
    expect(got.body).toEqual(file);
  });

  it('[003-AC18] 3 MB is allowed, one byte more is not', async () => {
    await upload(anna, png(LIMIT)).expect(201);
    const res = await upload(anna, png(LIMIT + 1)).expect(413);
    expect(res.body).toEqual({ error: { code: 'FILE_TOO_LARGE' } });
    expect(await db.media.count()).toBe(1);
  });

  it.each([
    ['HTML named PNG', Buffer.from('<script>alert(1)</script>'), 'image/png'],
    ['GIF', Buffer.from('GIF89a......'), 'image/png'],
    ['JSON', Buffer.from('{"a":1}'), 'application/json'],
    ['nothing', Buffer.alloc(0), 'image/png'],
  ])('[003-AC18] %s is refused', async (_name, file, type) => {
    const res = await upload(anna, file, type).expect(415);
    expect(res.body).toEqual({ error: { code: 'FILE_TYPE' } });
    expect(await db.media.count()).toBe(0);
  });

  it('[003-AC18] the size of the picture must be real', async () => {
    for (const query of ['', 'width=0&height=5', 'width=1441&height=5', 'width=a&height=5']) {
      await upload(anna, png(), 'image/png', query).expect(400);
    }
  });
});

describe('avatar', () => {
  it('[003-AC19] a new photo removes the old file', async () => {
    const first = await setAvatar(anna);
    const second = await setAvatar(anna);
    expect((await db.media.findMany()).map((file) => file.id)).toEqual([second]);
    expect(await db.mediaBlob.count()).toBe(1);
    await anna.get(`/api/media/${first}`).expect(404);
    // The same photo again must not remove itself.
    await anna.put('/api/me/avatar', { mediaId: second }).expect(200);
    expect(await db.media.count()).toBe(1);
  });

  it('[003-AC19] removing the photo removes the file', async () => {
    await setAvatar(anna);
    const { body } = await anna.delete('/api/me/avatar').expect(200);
    expect(body.user.avatarUrl).toBeNull();
    expect(await db.media.count()).toBe(0);
    await anna.delete('/api/me/avatar').expect(200);
  });

  it('[003-AC19] two photos at once leave one file', async () => {
    const files = await Promise.all([upload(anna, png()), upload(anna, png())]);
    await Promise.all(files.map(({ body }) => anna.put('/api/me/avatar', { mediaId: body.media.id })));
    const { avatarId } = await db.user.findUniqueOrThrow({ where: { id: anna.id } });
    expect((await db.media.findMany()).map((file) => file.id)).toEqual([avatarId]);
  });

  it('[003-AC19] a file of another person or of a post cannot be my photo', async () => {
    const { body } = await upload(bobur, png());
    await anna.put('/api/me/avatar', { mediaId: body.media.id }).expect(404);
    const post = await db.post.create({ data: { authorId: bobur.id } });
    await db.media.update({ where: { id: body.media.id }, data: { postId: post.id } });
    await bobur.put('/api/me/avatar', { mediaId: body.media.id }).expect(404);
    await anna.put('/api/me/avatar', {}).expect(400);
  });

  it('[003-AC20] only logged-in people see it; a file that is not an avatar is only for its owner', async () => {
    const id = await setAvatar(anna);
    const got = await bobur.get(`/api/media/${id}`).expect(200);
    expect(got.headers['cache-control']).toBe('private, no-cache');
    await bobur.get(`/api/media/${id}`).set('If-None-Match', got.headers.etag!).expect(304);
    await request(app).get(`/api/media/${id}`).expect(401);
    await request(app).post('/api/media?width=1&height=1').set('Origin', 'http://localhost:5173').send(png()).expect(401);

    const { body } = await upload(anna, png());
    await bobur.get(body.media.url).expect(404);
    await anna.get(body.media.url).expect(200);
    await anna.get('/api/media/unknown').expect(404);
  });
});

describe('video', () => {
  const VIDEO_LIMIT = 15 * 1024 * 1024;

  it('[004-AC12] the server keeps an MP4 with its size and length', async () => {
    const { body } = await uploadVideo(anna).expect(201);
    expect(await db.media.findUnique({ where: { id: body.media.id } })).toMatchObject({
      ownerId: anna.id, kind: 'VIDEO', mimeType: 'video/mp4', width: 1280, height: 720, durationSec: 12.5, sizeBytes: 1000, postId: null,
    });
    const got = await anna.get(body.media.url).expect(200);
    expect(got.headers['content-type']).toBe('video/mp4');
    expect(got.body).toEqual(mp4());
  });

  it('[004-AC12] 15 MB is allowed, one byte more is not', async () => {
    await uploadVideo(anna, mp4(VIDEO_LIMIT)).expect(201);
    const res = await uploadVideo(anna, mp4(VIDEO_LIMIT + 1)).expect(413);
    expect(res.body).toEqual({ error: { code: 'FILE_TOO_LARGE' } });
    expect(await db.media.count()).toBe(1);
  });

  it.each([
    ['MOV', mp4(1000, 'qt  ')],
    ['HEIC photo', mp4(1000, 'heic')],
    ['WebM', Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4, 5, 6, 7, 8])],
    ['text', Buffer.from('this is not a video')],
  ])('[004-AC12] %s with the name of an MP4 is refused', async (_name, file) => {
    const res = await uploadVideo(anna, file).expect(415);
    expect(res.body).toEqual({ error: { code: 'FILE_TYPE' } });
    expect(await db.media.count()).toBe(0);
  });

  it('[004-AC12] the length and the size must be there and be small enough', async () => {
    const size = 'width=1280&height=720';
    for (const query of [size, `${size}&durationSec=0`, `${size}&durationSec=31`, `${size}&durationSec=abc`, 'width=1281&height=720&durationSec=5', 'width=720&height=1281&durationSec=5', 'durationSec=5']) {
      await uploadVideo(anna, mp4(), query).expect(400);
    }
    expect(await db.media.count()).toBe(0);
    await uploadVideo(anna, mp4(), 'width=720&height=1280&durationSec=30.04').expect(201); // a phone writes 30 seconds like this
    await upload(anna, png(), 'image/png', 'width=5&height=5&durationSec=5').expect(400); // a photo has no length
  });

  it('[004-AC16] a video cannot be the photo of the profile', async () => {
    const photo = await setAvatar(anna);
    const { body } = await uploadVideo(anna);
    await anna.put('/api/me/avatar', { mediaId: body.media.id }).expect(404);
    expect((await db.user.findUniqueOrThrow({ where: { id: anna.id } })).avatarId).toBe(photo);
  });

  it('[004-AC13] who may open a file', async () => {
    const { body } = await uploadVideo(anna);
    const open = (user: TestUser, status: number) => user.get(body.media.url).expect(status);
    await open(anna, 200);
    const hidden = await open(bobur, 404); // no post yet
    expect(hidden.body).toEqual((await bobur.get('/api/media/unknown').expect(404)).body);
    await request(app).get(body.media.url).expect(401);

    const post = await db.post.create({ data: { authorId: anna.id } });
    await db.media.update({ where: { id: body.media.id }, data: { postId: post.id } });
    await open(bobur, 200);
    await anna.put('/api/me/privacy', { isPrivate: true }).expect(200);
    await open(bobur, 404);
    await bobur.put(`/api/users/${anna.id}/follow`).expect(200);
    await open(bobur, 404); // the request still waits
    await anna.post(`/api/me/follow-requests/${bobur.id}/accept`).expect(204);
    await open(bobur, 200);
    await open(anna, 200);
    await request(app).get(body.media.url).expect(401);
  });

  it.each([
    ['bytes=0-0', 0, 0],
    ['bytes=100-299', 100, 299],
    ['bytes=990-', 990, 999],
    ['bytes=990-5000', 990, 999],
    ['bytes=-10', 990, 999],
    ['bytes=-5000', 0, 999],
  ])('[004-AC14] a part of a video: %s', async (range, start, end) => {
    const { body } = await uploadVideo(anna);
    const got = await anna.get(body.media.url).set('Range', range).expect(206);
    expect(got.headers['content-range']).toBe(`bytes ${start}-${end}/1000`);
    expect(got.headers['content-length']).toBe(String(end - start + 1));
    expect(got.headers['content-type']).toBe('video/mp4');
    expect(got.body).toEqual(mp4().subarray(start, end + 1));
  });

  it('[004-AC14] a part that is not in the file, a strange text, a stranger', async () => {
    const { body } = await uploadVideo(anna);
    for (const range of ['bytes=1000-', 'bytes=-0']) {
      const wrong = await anna.get(body.media.url).set('Range', range).expect(416);
      expect(wrong.headers['content-range']).toBe('bytes */1000');
    }
    const whole = await anna.get(body.media.url).set('Range', 'pages=1-2').expect(200);
    expect(whole.headers['accept-ranges']).toBe('bytes');
    await bobur.get(body.media.url).set('Range', 'bytes=0-9').expect(404);
  });
});

describe('cleaner', () => {
  const HOUR = 60 * 60 * 1000;

  it('[004-AC15] only old files without a post and an avatar are removed', async () => {
    const age = (id: string, hours: number) => db.media.update({ where: { id }, data: { createdAt: new Date(Date.now() - hours * HOUR) } });
    const forgotten = (await uploadVideo(anna)).body.media.id;
    const fresh = (await upload(anna, png())).body.media.id;
    const posted = (await uploadVideo(anna)).body.media.id;
    const avatar = await setAvatar(bobur);
    const post = await db.post.create({ data: { authorId: anna.id } });
    await db.media.update({ where: { id: posted }, data: { postId: post.id } });
    await Promise.all([age(forgotten, 24.1), age(fresh, 23.9), age(posted, 100), age(avatar, 100)]);

    expect(await removeForgottenFiles(db)).toBe(1);
    expect((await db.media.findMany()).map((file) => file.id).sort()).toEqual([fresh, posted, avatar].sort());
    expect(await db.mediaBlob.count()).toBe(3);
  });

  it('[004-AC15] a file that becomes an avatar right now is not removed', async () => {
    const id = (await upload(anna, png())).body.media.id;
    await db.media.update({ where: { id }, data: { createdAt: new Date(Date.now() - 25 * HOUR) } });
    let cleaning: Promise<number> | undefined;
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: anna.id }, data: { avatarId: id } });
      cleaning = removeForgottenFiles(db); // the cleaner starts before the avatar is saved
      await new Promise((done) => setTimeout(done, 300));
    });
    await cleaning;
    expect((await db.user.findUniqueOrThrow({ where: { id: anna.id } })).avatarId).toBe(id);
  });

  it('[004-AC15] it works at the start and then every hour, an error does not stop it', async () => {
    vi.useFakeTimers();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const clean = vi.fn().mockRejectedValueOnce(new Error('no database')).mockResolvedValue(0);
      startCleaner({ $transaction: clean } as never);
      expect(clean).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(2 * HOUR);
      expect(clean).toHaveBeenCalledTimes(3);
      expect(log).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
      log.mockRestore();
    }
  });
});
