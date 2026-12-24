import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, db, newUser, png, setAvatar, upload, type TestUser } from './support/people.js';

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
