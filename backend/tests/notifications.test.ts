// Notifications: which events give one, the order, the number, "seen" and the rights.
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { app, db, newUser, ORIGIN, PASSWORD, png, upload, type TestUser } from './support/people.js';
import { follow, setPrivate } from './support/talk.js';

const PATH = '/api/me/notifications';
type Item = { key: string; type: string; actor: object & { username: string }; createdAt: string; post: { id: string; cover: object | null } | null; text: string | null; followState: string | null };

const newPost = (author: TestUser) => db.post.create({ data: { authorId: author.id } });
const like = (user: TestUser, postId: string) => user.put(`/api/posts/${postId}/like`).expect(204);
const likeComment = (user: TestUser, id: string) => user.put(`/api/comments/${id}/like`).expect(204);
async function write(user: TestUser, postId: string, text = 'hi', parentId?: string): Promise<string> {
  const { body } = await user.post(`/api/posts/${postId}/comments`, { text, parentId }).expect(201);
  return body.comment.id;
}
const list = async (user: TestUser, query = '') =>
  (await user.get(`${PATH}${query}`).expect(200)).body as { items: Item[]; nextCursor: string | null; seenAt: string | null };
const count = async (user: TestUser) => (await user.get(`${PATH}/count`).expect(200)).body.total as number;
const see = (user: TestUser, until: string) => user.put(`${PATH}/seen`, { until }).expect(204);
/** What the page does: loads the list and says that it was shown. */
const openPage = async (user: TestUser) => see(user, (await list(user)).items[0]!.createdAt);
/** Short: "REPLY reader". */
const short = async (user: TestUser) => (await list(user)).items.map((item) => `${item.type} ${item.actor.username}`);

let author: TestUser;
let reader: TestUser;
let postId: string;
beforeEach(async () => {
  await db.user.deleteMany();
  [author, reader] = [await newUser('author'), await newUser('reader')];
  postId = (await newPost(author)).id;
});

describe('what gives a notification', () => {
  it('[016-AC1] a like on my post, without private data', async () => {
    const { body } = await upload(author, png());
    await db.media.update({ where: { id: body.media.id }, data: { postId } });
    await like(reader, postId);
    const { items } = await list(author);
    expect(items).toEqual([{
      key: `0:${reader.id}:${postId}`, type: 'POST_LIKE', createdAt: expect.any(String), text: null, followState: null,
      actor: { id: reader.id, username: 'reader', fullName: 'Name reader', avatarUrl: null },
      post: { id: postId, cover: { kind: 'IMAGE', url: `/api/media/${body.media.id}` } },
    }]);
    expect(await short(reader)).toEqual([]);
  });

  it('[016-AC2] a like on my comment and on my reply', async () => {
    const mine = await write(reader, postId, 'my comment');
    const answer = await write(reader, postId, 'my reply', mine);
    await likeComment(author, mine);
    await likeComment(author, answer);
    expect((await list(reader)).items.map((item) => [item.type, item.text])).toEqual([['COMMENT_LIKE', 'my reply'], ['COMMENT_LIKE', 'my comment']]);
  });

  it('[016-AC3] a comment and a reply under my post, with the beginning of the text', async () => {
    const other = await newUser('other');
    const main = await write(reader, postId, '😀'.repeat(150));
    await write(other, postId, 'short', main);
    const { items } = await list(author);
    expect(items.map((item) => [item.type, item.actor.username, item.text])).toEqual([
      ['COMMENT', 'other', 'short'], ['COMMENT', 'reader', `${'😀'.repeat(100)}…`],
    ]);
  });

  it('[016-AC4] a reply to my comment comes once, also when the post is mine', async () => {
    const other = await newUser('other');
    const mainOfReader = await write(reader, postId);
    await write(other, postId, 'to reader', mainOfReader);
    expect(await short(reader)).toEqual(['REPLY other']);

    const mainOfAuthor = await write(author, postId);
    await db.comment.deleteMany({ where: { id: mainOfReader } });
    await write(other, postId, 'to author', mainOfAuthor);
    expect(await short(author)).toEqual(['REPLY other']);
    expect(await count(author)).toBe(1);
  });

  it('[016-AC5] a follow, a request, and a request that was accepted', async () => {
    await follow(reader, author);
    expect(await short(author)).toEqual(['FOLLOW reader']);
    await setPrivate(author);
    const other = await newUser('other');
    await follow(other, author);
    expect(await short(author)).toEqual(['FOLLOW_REQUEST other', 'FOLLOW reader']);
    await author.post(`/api/me/follow-requests/${other.id}/accept`).expect(204);
    expect(await short(author)).toEqual(['FOLLOW other', 'FOLLOW reader']);
  });

  it('[016-AC6] my own actions and a repost give nothing', async () => {
    await like(author, postId);
    const main = await write(author, postId);
    await write(author, postId, 'to myself', main);
    await likeComment(author, main);
    await reader.put(`/api/posts/${postId}/repost`).expect(204);
    expect(await short(author)).toEqual([]);
    expect(await count(author)).toBe(0);
  });
});

describe('the button beside a new follower', () => {
  it('[016-AC21] says whether I follow him, a request has no button', async () => {
    const [open, closed, asks] = [await newUser('open'), await newUser('closed'), await newUser('asks')];
    await Promise.all([open, closed, reader].map((user) => follow(user, author)));
    await setPrivate(closed);
    await setPrivate(author);
    await follow(asks, author);
    await follow(author, open);
    await follow(author, closed);
    const states = (await list(author)).items.map((item) => [item.actor.username, item.followState]);
    expect(Object.fromEntries(states)).toEqual({ asks: null, open: 'following', closed: 'requested', reader: 'none' });
    expect((await list(author)).items.map((item) => Object.keys(item.actor).sort())).toEqual(Array(4).fill(['avatarUrl', 'fullName', 'id', 'username']));
  });
});

describe('one like, one notification', () => {
  it('[016-AC7] like twice, unlike, like again: one row with the new time, and it is new again', async () => {
    await like(reader, postId);
    await like(reader, postId);
    const [first, ...rest] = (await list(author)).items;
    expect(rest).toEqual([]);
    await openPage(author);
    expect(await count(author)).toBe(0);
    await reader.delete(`/api/posts/${postId}/like`).expect(204);
    await like(reader, postId);
    const { items } = await list(author);
    expect(items.map((item) => item.key)).toEqual([first!.key]);
    expect(items[0]!.createdAt > first!.createdAt).toBe(true);
    expect(await count(author)).toBe(1);
  });

  it('[016-AC8] what is deleted leaves the list and the number', async () => {
    const steps: [make: () => Promise<unknown>, remove: () => Promise<unknown>][] = [
      [() => like(reader, postId), () => reader.delete(`/api/posts/${postId}/like`).expect(204)],
      [() => follow(reader, author), () => reader.delete(`/api/users/${author.id}/follow`).expect(204)],
    ];
    for (const [make, remove] of steps) {
      await make();
      expect([(await short(author)).length, await count(author)]).toEqual([1, 1]);
      await remove();
      expect([(await short(author)).length, await count(author)]).toEqual([0, 0]);
    }

    const comment = await write(reader, postId);
    await likeComment(author, comment);
    await reader.delete(`/api/comments/${comment}`).expect(204);
    expect([await short(author), await short(reader)]).toEqual([[], []]);

    await setPrivate(author);
    await follow(reader, author);
    await author.post(`/api/me/follow-requests/${reader.id}/reject`).expect(204);
    expect([await short(author), await count(author)]).toEqual([[], 0]);
  });

  it('[016-AC8] a deleted post and a deleted account take their notifications away', async () => {
    const mine = await write(reader, postId);
    await likeComment(author, mine);
    await author.delete(`/api/posts/${postId}`).expect(204);
    expect([await short(reader), await count(reader)]).toEqual([[], 0]);

    const second = (await newPost(author)).id;
    await like(reader, second);
    await write(reader, second);
    await follow(reader, author);
    expect(await count(author)).toBe(3);
    await reader.delete('/api/me', { password: PASSWORD }).expect(204);
    expect([await short(author), await count(author)]).toEqual([[], 0]);
  });
});

describe('the list', () => {
  /** Rows in all four tables, all with the same date, so that only the keys give the order. */
  async function fillWithEqualDates() {
    const createdAt = new Date('2026-12-01T10:00:00.000Z');
    const people = await Promise.all(Array.from({ length: 5 }, (_, i) => newUser(`person${i}`)));
    const posts = [postId, (await newPost(author)).id];
    const mine = await db.comment.create({ data: { postId, authorId: author.id, text: 'mine' } });
    await db.postLike.createMany({ data: people.flatMap(({ id }) => posts.map((post) => ({ userId: id, postId: post, createdAt }))) });
    await db.commentLike.createMany({ data: people.map(({ id }) => ({ userId: id, commentId: mine.id, createdAt })) });
    await db.comment.createMany({ data: people.map(({ id }) => ({ authorId: id, postId, text: 'x', createdAt })) });
    await db.follow.createMany({ data: people.map(({ id }) => ({ followerId: id, targetId: author.id, status: 'ACCEPTED' as const, createdAt })) });
    return 25;
  }

  it('[016-AC9] ten at a time; equal dates lose nothing and repeat nothing', async () => {
    const all = await fillWithEqualDates();
    for (const limit of [10, 3, 1]) {
      const keys: string[] = [];
      let cursor: string | null = '';
      while (cursor !== null) {
        const page: Awaited<ReturnType<typeof list>> = await list(author, `?limit=${limit}${cursor && `&cursor=${cursor}`}`);
        expect(page.items.length).toBeLessThanOrEqual(limit);
        keys.push(...page.items.map((item) => item.key));
        cursor = page.nextCursor;
      }
      expect(keys).toHaveLength(all);
      expect(new Set(keys).size).toBe(all);
    }
    expect((await list(author)).items).toHaveLength(10);
  });

  it('[016-AC9] the newest first, whatever it is', async () => {
    await like(reader, postId);
    await write(reader, postId);
    await follow(reader, author);
    await db.postLike.updateMany({ data: { createdAt: new Date(Date.now() + 1000) } });
    expect(await short(author)).toEqual(['POST_LIKE reader', 'FOLLOW reader', 'COMMENT reader']);
  });

  it('[016-AC9] a wrong cursor, limit or date is refused', async () => {
    const wrong = ['nonsense', Buffer.from('2026-12-01T10:00:00.000Z|0|not-an-id|x').toString('base64url'),
      Buffer.from(`2026-12-01T10:00:00.000Z|9|${reader.id}`).toString('base64url'),
      Buffer.from(`2026-12-01T10:00:00.000Z|0|${reader.id}`).toString('base64url')];
    for (const cursor of wrong) await author.get(`${PATH}?cursor=${cursor}`).expect(400);
    await author.get(`${PATH}?limit=11`).expect(400);
    for (const body of [{}, { until: 'yesterday' }, { until: new Date().toISOString(), userId: reader.id }]) {
      await author.put(`${PATH}/seen`, body).expect(400);
    }
  });
});

describe('the number and "seen"', () => {
  it('[016-AC10] requests and new events in one number, a request counts once and stays until the answer', async () => {
    await like(reader, postId);
    await setPrivate(author);
    const other = await newUser('other');
    await follow(other, author);
    expect(await count(author)).toBe(2);
    await openPage(author);
    expect(await count(author)).toBe(1);
    await author.post(`/api/me/follow-requests/${other.id}/accept`).expect(204);
    expect(await count(author)).toBe(0); // I saw it as a request
  });

  it('[016-AC11] [016-AC12] before the first visit everything is new, after it nothing', async () => {
    await like(reader, postId);
    await db.postLike.updateMany({ data: { createdAt: new Date('2026-12-01T10:00:00.000Z') } });
    await write(reader, postId);
    expect((await list(author)).seenAt).toBeNull();
    expect(await count(author)).toBe(2);
    const { items } = await list(author);
    await see(author, items[0]!.createdAt);
    expect(await count(author)).toBe(0);
    expect((await list(author)).seenAt).toBe(items[0]!.createdAt);
  });

  it('[016-AC13] loading the list is not enough, and what came after it stays new', async () => {
    await like(reader, postId);
    const { items } = await list(author);
    expect(await count(author)).toBe(1);
    await write(reader, postId);
    await see(author, items[0]!.createdAt);
    expect(await count(author)).toBe(1);
  });

  it('[016-AC13] the mark never goes back and never into the future', async () => {
    await see(author, '2100-01-01T00:00:00.000Z');
    await like(reader, postId);
    expect(await count(author)).toBe(1);
    await openPage(author);
    await see(author, '2000-01-01T00:00:00.000Z');
    expect(await count(author)).toBe(0);
  });
});

describe('rights', () => {
  it('[016-AC14] a hidden post gives no row, no text and no number', async () => {
    const mine = await write(reader, postId, 'mine');
    await write(author, postId, 'secret reply', mine);
    await likeComment(author, mine);
    expect(await count(reader)).toBe(2);
    await setPrivate(author);
    expect([await short(reader), await count(reader)]).toEqual([[], 0]);
    // An accepted follower sees the post, so the notifications are back.
    await db.follow.create({ data: { followerId: reader.id, targetId: author.id, status: 'ACCEPTED' } });
    expect([(await short(reader)).length, await count(reader)]).toEqual([2, 2]);
  });

  it('[016-AC14] a post saved before the account was closed is still visible', async () => {
    const mine = await write(reader, postId, 'mine');
    await reader.put(`/api/posts/${postId}/save`).expect(204);
    await write(author, postId, 'reply', mine);
    await setPrivate(author);
    expect(await short(reader)).toEqual(['REPLY author']);
  });

  it('[016-AC15] only my own notifications and my own mark', async () => {
    const other = await newUser('other');
    await like(reader, postId);
    await like(reader, (await newPost(other)).id);
    await openPage(other);
    expect([await count(other), await count(author)]).toEqual([0, 1]);
    expect(await short(author)).toEqual(['POST_LIKE reader']);
  });

  it.each(['author', 'reader'])('[017-AC5] [017-AC6] a block by the %s hides the likes and comments of the other one', async (blocker) => {
    const other = await newUser('other');
    const mine = await write(author, postId, 'mine');
    await like(reader, postId);
    await likeComment(reader, mine);
    const main = await write(reader, postId, 'main');
    await write(other, postId, 'under a hidden comment', main);
    await like(other, postId);
    await author.put(`/api/users/${reader.id}/follow`).expect(200);
    await reader.put(`/api/users/${author.id}/follow`).expect(200);
    const before = await short(author);
    expect([before.length, await count(author)]).toEqual([6, 6]);

    const [from, to] = blocker === 'author' ? [author, reader] : [reader, author];
    await from.put(`/api/users/${to.id}/block`).expect(204);
    expect([await short(author), await count(author)]).toEqual([['POST_LIKE other'], 1]);
    expect([await short(reader), await count(reader)]).toEqual([[], 0]); // the whole post is hidden from him

    // After "unblock" the old ones are back, but not the follow.
    await from.delete(`/api/users/${to.id}/block`).expect(204);
    expect(await short(author)).toEqual(before.filter((line) => line !== 'FOLLOW reader'));
  });

  it('[016-AC16] a guest gets 401 everywhere', async () => {
    await request(app).get(PATH).expect(401);
    await request(app).get(`${PATH}/count`).expect(401);
    await request(app).put(`${PATH}/seen`).set('Origin', ORIGIN).send({ until: new Date().toISOString() }).expect(401);
  });
});
