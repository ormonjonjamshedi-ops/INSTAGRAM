// Лента: что в ней, в каком порядке и по сколько.
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { app, db, newUser, type TestUser } from './support/people.js';

/** День января 2026: чем больше число, тем новее. */
const day = (number: number) => new Date(Date.UTC(2026, 0, number));
const newPost = async (author: TestUser, number: number) =>
  (await db.post.create({ data: { authorId: author.id, createdAt: day(number) } })).id;
const repost = (user: TestUser, postId: string, number: number) =>
  db.repost.create({ data: { userId: user.id, postId, createdAt: day(number) } });
const follow = (follower: TestUser, target: TestUser, status: 'ACCEPTED' | 'PENDING' = 'ACCEPTED') =>
  db.follow.create({ data: { followerId: follower.id, targetId: target.id, status } });
const setPrivate = (user: TestUser) => db.user.update({ where: { id: user.id }, data: { isPrivate: true } });

type Item = { key: string; section: string; repostedBy: { username: string } | null; post: { id: string } };
async function feed(user: TestUser, query = '') {
  const { body } = await user.get(`/api/feed${query}`).expect(200);
  const items = body.items as Item[];
  return { items, ids: items.map((item) => item.post.id), nextCursor: body.nextCursor as string | null };
}
/** Все части ленты подряд. */
async function wholeFeed(user: TestUser, limit = 10) {
  const parts: string[][] = [];
  let cursor: string | null = null;
  do {
    const part = await feed(user, `?limit=${limit}${cursor ? `&cursor=${cursor}` : ''}`);
    parts.push(part.ids);
    cursor = part.nextCursor;
  } while (cursor);
  return parts;
}

beforeEach(async () => {
  await db.user.deleteMany();
});

describe('what the feed has', () => {
  it('[007-AC1] my posts and accepted follows, newest first', async () => {
    const [me, friend, asked] = [await newUser('myself'), await newUser('friend'), await newUser('asked')];
    await setPrivate(friend);
    await setPrivate(asked);
    await follow(me, friend);
    await follow(me, asked, 'PENDING');
    const [first, second, third] = [await newPost(friend, 1), await newPost(me, 2), await newPost(friend, 3)];
    await newPost(asked, 4);
    const { ids, items, nextCursor } = await feed(me);
    expect(ids).toEqual([third, second, first]);
    expect(items.every((item) => item.section === 'following' && item.repostedBy === null)).toBe(true);
    expect(nextCursor).toBeNull();
  });

  it('[007-AC2] a repost stands at its own time with both names', async () => {
    const [me, friend, author] = [await newUser('myself'), await newUser('friend'), await newUser('author')];
    await follow(me, friend);
    const [old, mine] = [await newPost(author, 1), await newPost(me, 5)];
    const other = await newPost(author, 2);
    await repost(friend, old, 6);
    await repost(me, other, 3); // мой репост тоже в моей ленте
    const { ids, items } = await feed(me);
    expect(ids).toEqual([old, mine, other]);
    expect(items[0]).toMatchObject({ section: 'following', repostedBy: { username: 'friend' }, post: { author: { username: 'author' } } });
    expect(items[2]).toMatchObject({ section: 'following', repostedBy: { username: 'myself' } });
    // Ничего личного.
    expect(Object.keys(items[0]!.repostedBy!).sort()).toEqual(['avatarUrl', 'fullName', 'id', 'username']);
  });

  it('[007-AC3] one post once: the post wins, then the newest repost', async () => {
    const [me, friend, second, author] = [await newUser('myself'), await newUser('friend'), await newUser('second'), await newUser('author')];
    await follow(me, friend);
    await follow(me, second);
    const [ofFriend, ofAuthor] = [await newPost(friend, 1), await newPost(author, 2)];
    await repost(second, ofFriend, 9); // автор в моём круге: остаётся сам пост
    await repost(friend, ofAuthor, 4);
    await repost(second, ofAuthor, 5);
    const { items } = await feed(me);
    expect(items.map((item) => [item.post.id, item.repostedBy?.username])).toEqual([[ofAuthor, 'second'], [ofFriend, undefined]]);
    // И между частями повтора нет.
    expect(await wholeFeed(me, 1)).toEqual([[ofAuthor], [ofFriend]]);
  });

  it('[007-AC4] open accounts come after my circle, or at once without follows', async () => {
    const [me, friend, stranger] = [await newUser('myself'), await newUser('friend'), await newUser('stranger')];
    const [ofFriend, older, newer] = [await newPost(friend, 1), await newPost(stranger, 2), await newPost(stranger, 3)];
    expect((await feed(me)).items.map((item) => [item.post.id, item.section]))
      .toEqual([[newer, 'suggested'], [older, 'suggested'], [ofFriend, 'suggested']]);
    await follow(me, friend);
    await follow(me, stranger, 'PENDING'); // просил, пока аккаунт был закрыт, теперь он открыт
    expect((await feed(me)).items.map((item) => [item.post.id, item.section]))
      .toEqual([[ofFriend, 'following'], [newer, 'suggested'], [older, 'suggested']]);
    expect(await wholeFeed(me, 1)).toEqual([[ofFriend], [newer], [older]]);
  });

  it('[007-AC5] hidden posts never come', async () => {
    const [me, friend, closed] = [await newUser('myself'), await newUser('friend'), await newUser('closed')];
    await follow(me, friend);
    const hidden = await newPost(closed, 1);
    await setPrivate(closed);
    expect((await feed(me)).ids).toEqual([]);
    expect((await feed(closed)).ids).toEqual([hidden]);
  });
});

describe('parts of the feed', () => {
  it('[007-AC6] 25 posts are 10, 10 and 5', async () => {
    const [me, friend, stranger] = [await newUser('myself'), await newUser('friend'), await newUser('stranger')];
    await follow(me, friend);
    const mine: string[] = [];
    const others: string[] = [];
    for (let i = 1; i <= 13; i += 1) mine.unshift(await newPost(friend, i));
    for (let i = 1; i <= 12; i += 1) others.unshift(await newPost(stranger, i));
    const parts = await wholeFeed(me);
    expect(parts.map((part) => part.length)).toEqual([10, 10, 5]);
    expect(parts.flat()).toEqual([...mine, ...others]);
  });

  it('[007-AC6] posts and reposts of the same moment are neither lost nor repeated', async () => {
    const [me, friend, stranger] = [await newUser('myself'), await newUser('friend'), await newUser('stranger')];
    await follow(me, friend);
    const ids: string[] = [];
    for (let i = 0; i < 4; i += 1) ids.push(await newPost(friend, 1));
    for (let i = 0; i < 4; i += 1) {
      const id = await newPost(stranger, 1);
      ids.push(id);
      await repost(friend, id, 1);
    }
    for (let i = 0; i < 3; i += 1) ids.push(await newPost(stranger, 1));
    const seen = (await wholeFeed(me, 2)).flat();
    expect(seen).toHaveLength(11);
    expect([...seen].sort()).toEqual([...ids].sort());
  });

  it('[007-AC6] a new post between two parts moves nothing', async () => {
    const [me, stranger] = [await newUser('myself'), await newUser('stranger')];
    const [first, second] = [await newPost(stranger, 1), await newPost(stranger, 2)];
    const part = await feed(me, '?limit=1');
    expect(part.ids).toEqual([second]);
    await newPost(stranger, 3);
    expect((await feed(me, `?limit=1&cursor=${part.nextCursor}`)).ids).toEqual([first]);
  });

  it('[007-AC6] a wrong address is refused', async () => {
    const me = await newUser('myself');
    for (const query of ['cursor=wrong', 'cursor=following.wrong', 'cursor=other.MjAy', 'cursor=', 'limit=11']) {
      const res = await me.get(`/api/feed?${query}`).expect(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('[007-AC7] a guest gets 401', async () => {
    await request(app).get('/api/feed').expect(401);
  });
});
