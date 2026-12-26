// Ads: who may start one, how long it lives, who sees it and where.
import { beforeEach, describe, expect, it } from 'vitest';
import { db, newUser, png, upload, uploadVideo, type TestUser } from './support/people.js';
import { follow, setPrivate } from './support/talk.js';

const DAY = 24 * 60 * 60 * 1000;
let anna: TestUser; // she pays nothing, but she has the ads
let bobur: TestUser;
let vera: TestUser;
beforeEach(async () => {
  await db.user.deleteMany();
  [anna, bobur, vera] = [await newUser('anna'), await newUser('bobur'), await newUser('vera')];
});

async function newPost(user = anna, isVideo = false): Promise<string> {
  const file = isVideo ? await uploadVideo(user).expect(201) : await upload(user, png()).expect(201);
  return (await user.post('/api/posts', { caption: 'Салом', mediaIds: [file.body.media.id] }).expect(201)).body.post.id;
}
const start = (id: string, days = 3, user = anna) => user.put(`/api/ads/${id}`, { days });
async function newAd(user = anna, isVideo = false): Promise<string> {
  const id = await newPost(user, isVideo);
  await start(id, 3, user).expect(200);
  return id;
}
/** Puts the ad this many days into the past. */
const makeOlder = async (postId: string, days: number) => {
  const ad = await db.ad.findUniqueOrThrow({ where: { postId } });
  await db.ad.update({ where: { postId }, data: { startedAt: new Date(ad.startedAt.getTime() - days * DAY), endsAt: new Date(ad.endsAt.getTime() - days * DAY) } });
};
const seen = async (user: TestUser, place = 'feed'): Promise<string[]> =>
  (await user.get(`/api/ads?place=${place}`).expect(200)).body.items.map((item: { id: string; post?: { id: string } }) => item.post?.id ?? item.id);

describe('starting and stopping', () => {
  it.each([1, 3, 7])('[021-AC1] %i days: it starts at once, and only the owner learns the end', async (days) => {
    const id = await newPost();
    const { body } = await start(id, days).expect(200);
    const left = new Date(body.post.ad.endsAt).getTime() - Date.now();
    expect(Math.abs(left - days * DAY)).toBeLessThan(10_000);
    expect((await anna.get(`/api/posts/${id}`).expect(200)).body.post.ad).toEqual(body.post.ad);

    expect(await seen(bobur)).toEqual([id]);
    expect((await bobur.get(`/api/posts/${id}`).expect(200)).body.post).not.toHaveProperty('ad');
    const list = await bobur.get('/api/ads?place=feed').expect(200);
    expect(JSON.stringify(list.body)).not.toMatch(/endsAt|email|phone/);
  });

  it.each([0, 2, 30, '3', null])('[021-AC2] no such time: %j', async (days) => {
    const id = await newPost();
    const { body } = await anna.put(`/api/ads/${id}`, { days }).expect(400);
    expect(Object.keys(body.error.fields)).toEqual(['days']);
    expect(await db.ad.count()).toBe(0);
  });

  it('[021-AC2] not the post of another person, not a product, not from a private account', async () => {
    const id = await newPost();
    const codeOf = async (user: TestUser, postId: string, status: number) => (await start(postId, 3, user).expect(status)).body.error.code;
    expect(await codeOf(bobur, id, 403)).toBe('FORBIDDEN');
    expect(await codeOf(anna, crypto.randomUUID(), 404)).toBe('NOT_FOUND');
    await start('%00').expect(404);

    await anna.put('/api/me/seller', { isSeller: true }).expect(200);
    const photo = (await upload(anna, png()).expect(201)).body.media.id;
    const product = await anna.post('/api/products', { title: 'Курта', priceCents: 100, currency: 'TJS', mediaIds: [photo] }).expect(201);
    expect(await codeOf(anna, product.body.post.id, 403)).toBe('PRODUCT');

    await setPrivate(anna);
    expect(await codeOf(anna, id, 403)).toBe('PRIVATE_ACCOUNT');
    expect(await codeOf(bobur, id, 404)).toBe('NOT_FOUND');
    expect(await db.ad.count()).toBe(0);
  });

  it('[021-AC2] an ad that is running does not start again, also with two requests at once', async () => {
    const id = await newPost();
    const answers = await Promise.all([start(id, 1), start(id, 7)]);
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
    expect((await start(id).expect(409)).body.error.code).toBe('ALREADY_AD');
  });

  it('[021-AC3] the owner stops it, the post stays, and it may start again', async () => {
    const id = await newAd();
    await bobur.delete(`/api/ads/${id}`).expect(403);
    const { body } = await anna.delete(`/api/ads/${id}`).expect(200);
    expect(body.post).not.toHaveProperty('ad');
    expect(await seen(bobur)).toEqual([]);
    await bobur.get(`/api/posts/${id}`).expect(200);
    await anna.delete(`/api/ads/${id}`).expect(200); // twice is not an error
    await start(id, 7).expect(200);
    expect(await seen(bobur)).toEqual([id]);
  });

  it('[021-AC4] it ends by itself, and the same post may be an ad again', async () => {
    const id = await newAd();
    await makeOlder(id, 2.9);
    expect(await seen(bobur)).toEqual([id]);
    await makeOlder(id, 0.2);
    expect(await seen(bobur)).toEqual([]);
    expect((await anna.get(`/api/posts/${id}`).expect(200)).body.post).not.toHaveProperty('ad');
    await start(id).expect(200);
    expect(await seen(bobur)).toEqual([id]);
  });

  it('[021-AC4] a deleted post and a closed account show no ads', async () => {
    const [first, second] = [await newAd(), await newAd()];
    await anna.delete(`/api/posts/${first}`).expect(204);
    expect(await seen(bobur)).toEqual([second]);
    await follow(bobur, anna);
    await setPrivate(anna);
    expect(await seen(bobur)).toEqual([]); // also for a follower
    expect(await seen(vera)).toEqual([]);
  });
});

describe('who sees it', () => {
  it('[021-AC5] the last started is first, in parts, each one once', async () => {
    const ids = [await newAd(), await newAd(bobur), await newAd()];
    await makeOlder(ids[2]!, 1);
    const first = (await vera.get('/api/ads?place=feed&limit=2').expect(200)).body;
    const second = (await vera.get(`/api/ads?place=feed&limit=2&cursor=${first.nextCursor}`).expect(200)).body;
    expect([...first.items, ...second.items].map((post) => post.id)).toEqual([ids[1], ids[0], ids[2]]);
    expect(second.nextCursor).toBeNull();
    await vera.get('/api/ads?place=stories').expect(400);
    await vera.get('/api/ads').expect(400);
  });

  it('[021-AC5] the usual feed stays as it was', async () => {
    const id = await newPost();
    const before = (await bobur.get('/api/feed').expect(200)).body;
    await start(id).expect(200);
    expect((await bobur.get('/api/feed').expect(200)).body).toEqual(before);
  });

  it('[021-AC6] for Reels only posts with one video, with everything a reel needs', async () => {
    await newAd();
    const id = await newAd(anna, true);
    const { body } = await bobur.get('/api/ads?place=reels').expect(200);
    expect(body.items).toEqual([expect.objectContaining({ post: expect.objectContaining({ id }), followState: 'none', likedBy: [] })]);
    expect(await seen(bobur)).toHaveLength(2);
  });

  it('[021-AC7] not my own, nothing after a block in both directions, nothing from a banned account', async () => {
    const id = await newAd();
    expect([await seen(anna), await seen(bobur)]).toEqual([[], [id]]);
    await bobur.put(`/api/users/${anna.id}/block`).expect(204);
    await anna.put(`/api/users/${vera.id}/block`).expect(204);
    expect([await seen(bobur), await seen(vera)]).toEqual([[], []]);
    await db.block.deleteMany();
    await db.user.update({ where: { id: anna.id }, data: { bannedAt: new Date() } });
    expect(await seen(bobur)).toEqual([]);
  });

  it('[021-AC8] like, comment, save and report work as for a post', async () => {
    const id = await newAd();
    await bobur.put(`/api/posts/${id}/like`).expect(204);
    await bobur.post(`/api/posts/${id}/comments`, { text: 'Зебо' }).expect(201);
    await bobur.put(`/api/posts/${id}/save`).expect(204);
    await bobur.post('/api/reports', { kind: 'POST', id, reason: 'SPAM' }).expect((answer) => expect(answer.status).toBeLessThan(300));
    const { body } = await bobur.get('/api/ads?place=feed').expect(200);
    expect(body.items[0]).toMatchObject({ counts: { likes: 1, comments: 1 }, viewer: { liked: true, saved: true } });
  });
});
