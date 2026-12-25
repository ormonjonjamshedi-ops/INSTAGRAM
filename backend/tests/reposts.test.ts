// Репосты: кто может, кто видит пост после закрытия аккаунта, список в профиле.
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { canReactToPost, canViewPost } from '../src/core/access.js';
import { app, db, newUser, ORIGIN, png, upload, type TestUser } from './support/people.js';

/** Пост с одним фото. */
async function newPost(author: TestUser) {
  const { body } = await upload(author, png());
  const post = await db.post.create({ data: { authorId: author.id, media: { connect: { id: body.media.id } } } });
  return { id: post.id, photo: `/api/media/${body.media.id}` };
}
const pathOf = (postId: string) => `/api/posts/${postId}/repost`;
const setPrivate = (user: TestUser, isPrivate = true) => user.put('/api/me/privacy', { isPrivate }).expect(200);
const accept = (follower: TestUser, target: TestUser) =>
  db.follow.create({ data: { followerId: follower.id, targetId: target.id, status: 'ACCEPTED' } });
const missing = '00000000-0000-4000-8000-000000000000';

beforeEach(async () => {
  await db.user.deleteMany();
});

describe('making and cancelling a repost', () => {
  it('[011-AC1] a repost is kept', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const post = await newPost(author);
    await reader.put(pathOf(post.id)).expect(204);
    const { body } = await reader.get(`/api/posts/${post.id}`).expect(200);
    expect(body.post).toMatchObject({ counts: { reposts: 1 }, viewer: { reposted: true, canRepost: true } });
    expect((await reader.get('/api/users/reader/reposts').expect(200)).body.items).toMatchObject([{ id: post.id, author: { username: 'author' } }]);
  });

  it('[011-AC2] cancelling leaves the post and the reposts of others', async () => {
    const [author, reader, other] = [await newUser('author'), await newUser('reader'), await newUser('other')];
    const post = await newPost(author);
    await reader.put(pathOf(post.id)).expect(204);
    await other.put(pathOf(post.id)).expect(204);
    await reader.delete(pathOf(post.id)).expect(204);
    expect(await db.repost.findMany()).toMatchObject([{ userId: other.id, postId: post.id }]);
    expect(await db.post.count()).toBe(1);
  });

  it('[011-AC3] two reposts at the same moment make one with the first date', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const path = pathOf((await newPost(author)).id);
    const answers = await Promise.all([reader.put(path), reader.put(path)]);
    expect(answers.map((res) => res.status)).toEqual([204, 204]);
    const createdAt = new Date('2026-01-01T00:00:00Z');
    await db.repost.updateMany({ data: { createdAt } });
    await reader.put(path).expect(204);
    expect(await db.repost.findMany()).toMatchObject([{ userId: reader.id, createdAt }]);
    await reader.delete(path).expect(204);
    await reader.delete(path).expect(204);
  });

  it('[011-AC4] my own post and a private account cannot be reposted', async () => {
    const [author, follower] = [await newUser('author'), await newUser('follower')];
    const post = await newPost(author);
    await accept(follower, author);
    const own = await author.put(pathOf(post.id)).expect(403);
    expect(own.body).toEqual({ error: { code: 'CANNOT_REPOST' } });
    await setPrivate(author);
    const closed = await follower.put(pathOf(post.id)).expect(403);
    expect(closed.body).toEqual({ error: { code: 'CANNOT_REPOST' } });
    expect(await db.repost.count()).toBe(0);
  });

  it('[011-AC4] the account cannot close in the middle of a repost', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const post = await newPost(author);
    for (let i = 0; i < 8; i += 1) {
      await setPrivate(author, false);
      await db.repost.deleteMany();
      const [res] = await Promise.all([reader.put(pathOf(post.id)), setPrivate(author)]);
      // Либо репост успел раньше закрытия, либо его нет совсем.
      expect(await db.repost.count()).toBe(res.status === 204 ? 1 : 0);
      expect([204, 403, 404]).toContain(res.status);
    }
  });

  it('[011-AC5] a hidden and a missing post give the same answer', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const hidden = await newPost(author);
    await setPrivate(author);
    for (const id of [hidden.id, missing, 'no-such-post', '%00']) {
      const res = await reader.put(pathOf(id)).expect(404);
      expect(res.body).toEqual({ error: { code: 'NOT_FOUND' } });
      await reader.delete(pathOf(id)).expect(204);
    }
  });

  it('[011-AC6] an old repost can be cancelled after closing, not made again', async () => {
    const [author, follower] = [await newUser('author'), await newUser('follower')];
    const post = await newPost(author);
    await accept(follower, author);
    await follower.put(pathOf(post.id)).expect(204);
    await setPrivate(author);
    await follower.put(pathOf(post.id)).expect(204); // он уже есть, ничего не меняется
    const { body } = await follower.get(`/api/posts/${post.id}`).expect(200);
    expect(body.post.viewer).toMatchObject({ reposted: true, canRepost: false });
    await follower.delete(pathOf(post.id)).expect(204);
    await follower.put(pathOf(post.id)).expect(403);
  });

  it('[011-AC7] a guest gets 401 everywhere', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const path = pathOf((await newPost(author)).id);
    await reader.put(path).expect(204);
    await request(app).put(path).set('Origin', ORIGIN).expect(401);
    await request(app).delete(path).set('Origin', ORIGIN).expect(401);
    await request(app).get('/api/users/reader/reposts').expect(401);
    expect(await db.repost.count()).toBe(1);
  });
});

describe('the author closed the account after the repost', () => {
  it('[011-AC8] who sees the reposter sees the post, its files and page', async () => {
    const [author, reposter, stranger] = [await newUser('author'), await newUser('reposter'), await newUser('stranger')];
    const [post, other] = [await newPost(author), await newPost(author)];
    await reposter.put(pathOf(post.id)).expect(204);
    await setPrivate(author);
    for (const viewer of [reposter, stranger]) {
      await viewer.get(`/api/posts/${post.id}`).expect(200);
      await viewer.get(post.photo).expect(200);
      expect((await viewer.get('/api/users/reposter/reposts').expect(200)).body.items).toMatchObject([{ id: post.id }]);
      // Остальные посты автора скрыты.
      await viewer.get(`/api/posts/${other.id}`).expect(404);
      await viewer.get(other.photo).expect(404);
    }
    const feed = await reposter.get('/api/feed').expect(200);
    expect(feed.body.items).toMatchObject([{ post: { id: post.id }, repostedBy: { username: 'reposter' } }]);
  });

  it('[011-AC9] such a post can be liked, a save alone still cannot', async () => {
    const [author, reposter, stranger] = [await newUser('author'), await newUser('reposter'), await newUser('stranger')];
    const [reposted, saved] = [await newPost(author), await newPost(author)];
    await reposter.put(pathOf(reposted.id)).expect(204);
    await stranger.put(`/api/posts/${saved.id}/save`).expect(204);
    await setPrivate(author);
    expect(await canReactToPost(db, stranger.id, reposted.id)).toBe(true);
    await stranger.put(`/api/posts/${reposted.id}/like`).expect(204);
    await stranger.put(`/api/posts/${saved.id}/like`).expect(403);
    await stranger.put(pathOf(reposted.id)).expect(403); // новый репост нельзя
  });

  it('[011-AC10] without a visible repost the post is hidden', async () => {
    const [author, reposter, stranger, friend] = [await newUser('author'), await newUser('reposter'), await newUser('stranger'), await newUser('friend')];
    const post = await newPost(author);
    await reposter.put(pathOf(post.id)).expect(204);
    await accept(friend, reposter);
    await db.follow.create({ data: { followerId: stranger.id, targetId: reposter.id, status: 'PENDING' } });
    await setPrivate(author);
    await setPrivate(reposter);
    const see = async (viewer: TestUser) => [await canViewPost(db, viewer.id, post.id), await canReactToPost(db, viewer.id, post.id)];
    expect(await see(friend)).toEqual([true, true]);
    expect(await see(reposter)).toEqual([true, true]);
    expect(await see(stranger)).toEqual([false, false]); // запрос ещё не принят
    await stranger.get(post.photo).expect(404);

    await reposter.delete(pathOf(post.id)).expect(204);
    expect(await see(friend)).toEqual([false, false]);
    expect(await see(reposter)).toEqual([false, false]);
    expect(await see(author)).toEqual([true, true]);
  });
});

describe('the reposts of a person', () => {
  it('[011-AC11] newest reposts first, ten at a time', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const ids: string[] = [];
    for (let i = 0; i < 12; i += 1) {
      // Даты постов идут наоборот: список смотрит на дату репоста.
      const post = await db.post.create({ data: { authorId: author.id, createdAt: new Date(2026, 0, 28 - i) } });
      await db.repost.create({ data: { userId: reader.id, postId: post.id, createdAt: new Date(2026, 5, 1 + Math.floor(i / 2)) } });
      ids.push(post.id);
    }
    const first = (await author.get('/api/users/reader/reposts').expect(200)).body;
    const second = (await author.get(`/api/users/reader/reposts?cursor=${first.nextCursor}`).expect(200)).body;
    const seen = [...first.items, ...second.items].map((post: { id: string }) => post.id);
    expect([first.items.length, second.items.length, second.nextCursor]).toEqual([10, 2, null]);
    expect([...seen].sort()).toEqual([...ids].sort());
    expect(new Set(seen.slice(0, 2))).toEqual(new Set(ids.slice(-2)));
    await author.get('/api/users/reader/reposts?cursor=wrong').expect(400);
  });

  it('[011-AC12] a stranger gets no reposts of a private account', async () => {
    const [author, reader, friend] = [await newUser('author'), await newUser('reader'), await newUser('friend')];
    await reader.put(pathOf((await newPost(author)).id)).expect(204);
    await accept(friend, reader);
    await setPrivate(reader);
    const res = await author.get('/api/users/reader/reposts').expect(403);
    expect(res.body).toEqual({ error: { code: 'PRIVATE_ACCOUNT' } });
    expect((await friend.get('/api/users/reader/reposts').expect(200)).body.items).toHaveLength(1);
    await author.get('/api/users/nobody/reposts').expect(404);
  });
});
