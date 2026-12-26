// The shop: who may sell, what a product has, where it is shown and where it is not.
import { beforeEach, describe, expect, it } from 'vitest';
import { db, newUser, png, upload, uploadVideo, type TestUser } from './support/people.js';
import { follow, messages, open, send, setPrivate } from './support/talk.js';

let anna: TestUser; // the seller
let bobur: TestUser;
let vera: TestUser;
beforeEach(async () => {
  await db.conversation.deleteMany();
  await db.user.deleteMany();
  await db.hashtag.deleteMany();
  [anna, bobur, vera] = [await newUser('anna'), await newUser('bobur'), await newUser('vera')];
  await setSeller(anna);
});

const setSeller = (user: TestUser, isSeller = true) => user.put('/api/me/seller', { isSeller }).expect(200);
const photo = async (user: TestUser) => (await upload(user, png()).expect(201)).body.media.id as string;
const good = { title: 'Куртаи сурх', priceCents: 12_550, currency: 'TJS', caption: 'Нав #курта' };

async function sell(user = anna, changes: object = {}): Promise<string> {
  const { body } = await user.post('/api/products', { ...good, mediaIds: [await photo(user)], ...changes }).expect(201);
  return body.post.id;
}
const newPost = async (user: TestUser, caption = '') =>
  (await user.post('/api/posts', { caption, mediaIds: [await photo(user)] }).expect(201)).body.post.id as string;
const idsOf = async (user: TestUser, path: string): Promise<string[]> =>
  (await user.get(path).expect(200)).body.items.map((item: { id: string; post?: { id: string } }) => item.post?.id ?? item.id);
const shop = (user: TestUser) => idsOf(user, '/api/users/anna/products');
const suggested = (user: TestUser) => idsOf(user, '/api/products/suggested');

describe('selling', () => {
  it('[034-AC1] only a seller may sell; when it is off, the goods are hidden, and they come back', async () => {
    const file = await photo(bobur);
    const { body } = await bobur.post('/api/products', { ...good, mediaIds: [file] }).expect(403);
    expect(body.error.code).toBe('NOT_SELLER');

    const id = await sell();
    expect((await bobur.get('/api/users/anna').expect(200)).body.profile.isSeller).toBe(true);
    await setSeller(anna, false);
    expect((await bobur.get('/api/users/anna').expect(200)).body.profile.isSeller).toBe(false);
    expect([await shop(bobur), await suggested(bobur)]).toEqual([[], []]);
    await bobur.get(`/api/posts/${id}`).expect(200); // the link still works
    await setSeller(anna);
    expect([await shop(bobur), await suggested(bobur)]).toEqual([[id], [id]]);
    await anna.put('/api/me/seller', { isSeller: 'yes' }).expect(400);
  });

  it('[034-AC2] a product has photos, a name, a price and a description', async () => {
    const mediaIds = [await photo(anna), await photo(anna)];
    const { body } = await anna.post('/api/products', { ...good, title: ' Куртаи сурх ', mediaIds }).expect(201);
    expect(body.post).toMatchObject({
      caption: 'Нав #курта', author: { username: 'anna' }, media: mediaIds.map((id) => ({ id, kind: 'IMAGE' })),
      product: { title: 'Куртаи сурх', priceCents: 12_550, currency: 'TJS', isSold: false }, viewer: { isOwner: true, canRepost: false },
    });
    expect((await bobur.get(`/api/posts/${body.post.id}`).expect(200)).body.post.product).toEqual(body.post.product);
    expect(JSON.stringify(body)).not.toMatch(/email|phone/);
  });

  it.each([
    ['title', ''], ['title', 'x'.repeat(101)], ['priceCents', 0], ['priceCents', 1.5], ['priceCents', 1_000_000_000], ['priceCents', '5'],
    ['currency', 'EUR'], ['caption', 'x'.repeat(2201)], ['mediaIds', []],
  ])('[034-AC3] a wrong %s is refused: %j', async (field, value) => {
    const { body } = await anna.post('/api/products', { ...good, mediaIds: [await photo(anna)], [field]: value }).expect(400);
    expect(Object.keys(body.error.fields)).toEqual([field]);
    expect(await db.post.count()).toBe(0);
  });

  it('[034-AC3] the biggest and the smallest price, no video and no file of another person', async () => {
    await sell(anna, { priceCents: 1, title: 'x'.repeat(100) });
    await sell(anna, { priceCents: 999_999_999, currency: 'USD', caption: '' });
    const video = (await uploadVideo(anna).expect(201)).body.media.id;
    for (const id of [video, await photo(bobur)]) {
      const { body } = await anna.post('/api/products', { ...good, mediaIds: [id] }).expect(400);
      expect(body.error.fields).toEqual({ mediaIds: 'INVALID' });
    }
    expect(await db.product.count()).toBe(2);
  });

  it('[034-AC4] only the owner changes and deletes it', async () => {
    const id = await sell();
    const file = await photo(anna);
    const { body } = await anna.patch(`/api/products/${id}`, { priceCents: 900, currency: 'RUB', mediaIds: [file] }).expect(200);
    expect(body.post).toMatchObject({ caption: good.caption, media: [{ id: file }], product: { title: good.title, priceCents: 900, currency: 'RUB' } });
    expect(body.post.editedAt).not.toBeNull();
    expect(body.post.media).toHaveLength(1);

    await bobur.patch(`/api/products/${id}`, { priceCents: 1 }).expect(403);
    await bobur.put(`/api/products/${id}/sold`, { isSold: true }).expect(403);
    await bobur.delete(`/api/posts/${id}`).expect(403);
    await anna.delete(`/api/posts/${id}`).expect(204);
    expect(await db.product.count()).toBe(0);
    await anna.patch(`/api/products/${id}`, { priceCents: 1 }).expect(404);
  });

  it('[034-AC4] a product is not changed as a post, and a post is not a product', async () => {
    const [id, post] = [await sell(), await newPost(anna)];
    const video = (await uploadVideo(anna).expect(201)).body.media.id;
    await anna.patch(`/api/posts/${id}`, { mediaIds: [video] }).expect(404);
    await anna.patch(`/api/products/${id}`, { mediaIds: [video] }).expect(400);
    await anna.patch(`/api/products/${post}`, { priceCents: 1 }).expect(404);
    await anna.put(`/api/products/${post}/sold`, { isSold: true }).expect(404);
  });

  it('[034-AC5] a sold product stays in the profile only, and it can be taken back', async () => {
    const id = await sell();
    for (let i = 0; i < 2; i += 1) {
      const { body } = await anna.put(`/api/products/${id}/sold`, { isSold: true }).expect(200);
      expect(body.post.product.isSold).toBe(true);
    }
    expect([await shop(bobur), await suggested(bobur)]).toEqual([[id], []]);
    await anna.put(`/api/products/${id}/sold`, { isSold: false }).expect(200);
    expect(await suggested(bobur)).toEqual([id]);
  });
});

describe('where it is shown', () => {
  it('[034-AC6] the shop of a person: new first, in parts, without the usual posts', async () => {
    const ids = [await sell(), await sell(), await sell()].reverse();
    await newPost(anna);
    const { body } = await bobur.get('/api/users/anna/products?limit=2').expect(200);
    expect(body.items.map((post: { id: string }) => post.id)).toEqual(ids.slice(0, 2));
    expect(await idsOf(bobur, `/api/users/anna/products?limit=2&cursor=${body.nextCursor}`)).toEqual(ids.slice(2));
    await bobur.get('/api/users/nobody/products').expect(404);
  });

  it('[034-AC6] [034-AC9] a private seller: only accepted followers, and never in the feed', async () => {
    const id = await sell();
    await follow(bobur, anna);
    await setPrivate(anna);
    expect(await shop(bobur)).toEqual([id]);
    expect(await suggested(bobur)).toEqual([]);
    expect((await vera.get('/api/users/anna/products').expect(403)).body.error.code).toBe('PRIVATE_ACCOUNT');
    await vera.get(`/api/posts/${id}`).expect(404);
  });

  it('[034-AC7] a product is not among the posts, in no list', async () => {
    const [id, post] = [await sell(), await newPost(anna, '#курта')];
    await follow(bobur, anna);
    const lists = ['/api/users/anna/posts', '/api/feed', '/api/search/explore', `/api/search/tags/${encodeURIComponent('курта')}/posts`];
    for (const path of lists) expect(await idsOf(bobur, path), path).toEqual([post]);
    expect(await idsOf(vera, '/api/feed')).toEqual([post]); // the suggested part of the feed
    expect(await idsOf(bobur, '/api/reels')).not.toContain(id);
    expect((await bobur.get('/api/users/anna').expect(200)).body.profile.counts.posts).toBe(1);
    expect((await bobur.put(`/api/posts/${id}/repost`).expect(403)).body.error.code).toBe('CANNOT_REPOST');
  });

  it('[034-AC8] the goods for the feed go from new to old, each one once', async () => {
    const ids = [await sell(), await sell(), await sell()].reverse();
    const { body } = await bobur.get('/api/products/suggested?limit=2').expect(200);
    const rest = await bobur.get(`/api/products/suggested?limit=2&cursor=${body.nextCursor}`).expect(200);
    expect([...body.items, ...rest.body.items].map((post) => post.id)).toEqual(ids);
    expect(rest.body.nextCursor).toBeNull();
  });

  it('[034-AC9] not my own goods, and nothing after a block, in both directions', async () => {
    await sell();
    expect(await suggested(anna)).toEqual([]);
    await bobur.put(`/api/users/${anna.id}/block`).expect(204);
    await anna.put(`/api/users/${vera.id}/block`).expect(204);
    for (const user of [bobur, vera]) {
      expect(await suggested(user)).toEqual([]);
      await user.get('/api/users/anna/products').expect(404);
    }
  });
});

describe('buying', () => {
  it('[034-AC10] a product goes to the seller in a message with its name and price', async () => {
    const id = await sell();
    const talk = await open(bobur, anna);
    await send(bobur, talk, { postId: id }).expect(201);
    expect((await messages(anna, talk)).items[0].post).toMatchObject({ id, cover: { kind: 'IMAGE' }, product: { title: good.title, priceCents: 12_550, currency: 'TJS' } });
  });

  it('[034-AC11] like, comment, save and report work as for a post', async () => {
    const id = await sell();
    await bobur.put(`/api/posts/${id}/like`).expect((res) => expect(res.status).toBeLessThan(300));
    await bobur.put(`/api/posts/${id}/save`).expect((res) => expect(res.status).toBeLessThan(300));
    await bobur.post(`/api/posts/${id}/comments`, { text: 'Андоза?' }).expect(201);
    const { body } = await bobur.get(`/api/posts/${id}`).expect(200);
    expect(body.post).toMatchObject({ counts: { likes: 1, comments: 1 }, viewer: { liked: true, saved: true } });
    expect(await idsOf(bobur, '/api/me/saved')).toEqual([id]);
    const news = (await anna.get('/api/me/notifications').expect(200)).body.items;
    expect(news).toHaveLength(2);
    await bobur.post('/api/reports', { kind: 'POST', id, reason: 'SPAM' }).expect((res) => expect(res.status).toBeLessThan(300));
    expect(await db.report.count({ where: { postId: id, accusedId: anna.id } })).toBe(1);
  });

  it('[034-AC12] a deleted product: 404, and the message stays without it', async () => {
    const id = await sell();
    const talk = await open(bobur, anna);
    await send(bobur, talk, { postId: id }).expect(201);
    await anna.delete(`/api/posts/${id}`).expect(204);
    await bobur.get(`/api/posts/${id}`).expect(404);
    expect((await messages(bobur, talk)).items[0]).toMatchObject({ kind: 'POST', post: null });
  });
});
