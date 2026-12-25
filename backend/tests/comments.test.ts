// Comments and replies: writing, reading, likes, deleting and who may do it.
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client.js';
import { addComment, likeComment } from '../src/modules/comments/comments.service.js';
import { app, db, newUser, ORIGIN, setAvatar, type TestUser } from './support/people.js';

const MISSING = '00000000-0000-4000-8000-000000000000';

const newPost = async (author: TestUser) => (await db.post.create({ data: { authorId: author.id } })).id;
const setPrivate = (user: TestUser) => user.put('/api/me/privacy', { isPrivate: true }).expect(200);

/** Writes a comment through the server and returns it. */
async function write(user: TestUser, postId: string, text = 'text', parentId?: string) {
  const { body } = await user.post(`/api/posts/${postId}/comments`, { text, parentId }).expect(201);
  return body.comment;
}

/** Puts comments into the database, the oldest first. Every one is a minute newer than the one before. */
async function manyComments(author: TestUser, postId: string, count: number, parentId?: string) {
  const ids: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const createdAt = new Date(Date.UTC(2026, 0, 1, 0, i));
    ids.push((await db.comment.create({ data: { postId, authorId: author.id, parentId, text: `${i}`, createdAt } })).id);
  }
  return ids;
}
const putLike = (user: TestUser, commentId: string) => db.commentLike.create({ data: { userId: user.id, commentId } });

async function list(user: TestUser, path: string) {
  const { body } = await user.get(path).expect(200);
  return { ...body, ids: body.items.map((item: { id: string }) => item.id) as string[] };
}
const commentsOf = (user: TestUser, postId: string, query = '') => list(user, `/api/posts/${postId}/comments${query}`);
const repliesOf = (user: TestUser, commentId: string, query = '') => list(user, `/api/comments/${commentId}/replies${query}`);

let owner: TestUser;
let reader: TestUser;
let postId: string;
beforeEach(async () => {
  await db.user.deleteMany();
  [owner, reader] = [await newUser('owner'), await newUser('reader')];
  postId = await newPost(owner);
});

describe('writing', () => {
  it('[009-AC1] a comment is kept, spaces around it are cut, lines stay', async () => {
    const comment = await write(reader, postId, '  first\r\nsecond \n');
    expect(comment).toEqual({
      id: expect.any(String), parentId: null, text: 'first\nsecond', photo: null, createdAt: expect.any(String),
      author: { id: reader.id, username: 'reader', fullName: 'Name reader', avatarUrl: null },
      counts: { likes: 0, replies: 0 }, viewer: { liked: false, canDelete: true },
    });
    expect((await commentsOf(owner, postId)).items).toEqual([comment]);
  });

  it('[009-AC2] empty, only spaces and 501 letters are refused, 500 are fine', async () => {
    const path = `/api/posts/${postId}/comments`;
    for (const [text, reason] of [['', 'REQUIRED'], [' \n ', 'REQUIRED'], [undefined, 'REQUIRED'], ['a'.repeat(501), 'TOO_LONG'], ['a\0b', 'INVALID'], [5, 'INVALID']]) {
      const { body } = await reader.post(path, { text }).expect(400);
      expect(body.error).toEqual({ code: 'VALIDATION_ERROR', fields: { text: reason } });
    }
    await reader.post(path, { text: 'a', authorId: owner.id }).expect(400);
    expect(await db.comment.count()).toBe(0);
    await write(reader, postId, ` ${'a'.repeat(500)} `);
  });

  it('[009-AC3] a reply to a reply stands under the same comment', async () => {
    const comment = await write(reader, postId, 'question');
    const reply = await write(owner, postId, 'answer', comment.id);
    const second = await write(reader, postId, 'thanks', reply.id);
    expect([reply.parentId, second.parentId]).toEqual([comment.id, comment.id]);
    expect((await repliesOf(reader, comment.id)).ids).toEqual([reply.id, second.id]);
    expect((await commentsOf(reader, postId)).ids).toEqual([comment.id]);
  });

  it('[009-AC4] a missing comment and a comment of another post take no reply', async () => {
    const other = await write(reader, await newPost(owner));
    const path = `/api/posts/${postId}/comments`;
    for (const parentId of [MISSING, other.id]) {
      const { body } = await reader.post(path, { text: 'text', parentId }).expect(404);
      expect(body).toEqual({ error: { code: 'NOT_FOUND' } });
    }
    await reader.post(path, { text: 'text', parentId: 'wrong' }).expect(400);
    expect(await db.comment.count({ where: { postId } })).toBe(0);
  });

  it('[009-AC4] a comment deleted at the moment of replying is also not found', async () => {
    const { id: parentId } = await write(reader, postId);
    // Somebody deletes the comment after the check and before the reply.
    const create = async (args: Prisma.CommentCreateArgs) => {
      await db.comment.delete({ where: { id: parentId } });
      return db.comment.create(args);
    };
    const findFirst = db.comment.findFirst.bind(db.comment);
    const $transaction = (work: (tx: object) => unknown) => work({ comment: { create } });
    const slowDb = { post: db.post, comment: { findFirst }, $transaction } as unknown as PrismaClient;
    await expect(addComment(slowDb, reader.id, postId, { text: 'text', parentId })).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });
});

describe('the lists', () => {
  it('[009-AC5] most liked first, then the newest, ten at a time', async () => {
    const ids = await manyComments(reader, postId, 12);
    await putLike(owner, ids[0]!); // the two oldest
    await putLike(owner, ids[1]!);
    await putLike(reader, ids[1]!);
    const order = [ids[1], ids[0], ...ids.slice(2).reverse()];

    const first = await commentsOf(reader, postId);
    expect(first.ids).toEqual(order.slice(0, 10));
    expect(first.items[0]).toMatchObject({ counts: { likes: 2 }, viewer: { liked: true } });
    expect(first.items[1]).toMatchObject({ counts: { likes: 1 }, viewer: { liked: false } });
    const second = await commentsOf(reader, postId, `?cursor=${first.nextCursor}`);
    expect(second.ids).toEqual(order.slice(10));
    expect(second.nextCursor).toBeNull();
  });

  it('[009-AC5] comments of the same moment are neither lost nor repeated', async () => {
    const ids = await manyComments(reader, postId, 5);
    await db.comment.updateMany({ data: { createdAt: new Date() } });
    const first = await commentsOf(reader, postId, '?limit=2');
    const second = await commentsOf(reader, postId, `?limit=2&cursor=${first.nextCursor}`);
    const third = await commentsOf(reader, postId, `?limit=2&cursor=${second.nextCursor}`);
    expect([...first.ids, ...second.ids, ...third.ids].sort()).toEqual([...ids].sort());
  });

  it('[009-AC5] a wrong place or size is refused', async () => {
    const { nextCursor } = await manyComments(reader, postId, 2).then(() => commentsOf(reader, postId, '?limit=1'));
    const withoutLikes = nextCursor.split('.')[1];
    for (const query of ['cursor=wrong', 'cursor=', 'cursor=1.wrong', `cursor=x.${withoutLikes}`, `cursor=${withoutLikes}`, 'limit=0', 'limit=11']) {
      await reader.get(`/api/posts/${postId}/comments?${query}`).expect(400);
    }
  });

  it('[009-AC6] replies are hidden in the list, then oldest first, ten at a time', async () => {
    const { id } = await write(reader, postId);
    const ids = await manyComments(owner, postId, 11, id);
    const all = await commentsOf(reader, postId);
    expect(all.ids).toEqual([id]);
    expect(all.items[0].counts.replies).toBe(11);

    const first = await repliesOf(reader, id);
    expect(first.ids).toEqual(ids.slice(0, 10));
    const second = await repliesOf(reader, id, `?cursor=${first.nextCursor}`);
    expect(second.ids).toEqual(ids.slice(10));
    expect(second.nextCursor).toBeNull();
    await reader.get(`/api/comments/${id}/replies?cursor=wrong`).expect(400);
  });

  it('[009-AC7] the last comment of a part was deleted or liked: the next part has no error and loses nothing', async () => {
    const ids = (await manyComments(reader, postId, 4)).reverse();
    const first = await commentsOf(reader, postId, '?limit=2');
    const next = () => commentsOf(reader, postId, `?limit=2&cursor=${first.nextCursor}`);
    await putLike(owner, ids[1]!);
    expect((await next()).ids).toEqual(ids.slice(2));
    await db.comment.delete({ where: { id: ids[1]! } });
    expect((await next()).ids).toEqual(ids.slice(2));
  });

  it('[009-AC18] no email, phone or birthday of the writer', async () => {
    const photo = await setAvatar(reader);
    const { id } = await write(reader, postId);
    await write(reader, postId, 'reply', id);
    const items = [...(await commentsOf(owner, postId)).items, ...(await repliesOf(owner, id)).items];
    expect(items).toHaveLength(2);
    for (const { author } of items) {
      expect(author).toEqual({ id: reader.id, username: 'reader', fullName: 'Name reader', avatarUrl: `/api/media/${photo}` });
    }
  });
});

describe('who may read and write', () => {
  /** Everything that needs the right to see the post. */
  const actions = (post: string, comment: string) => [
    ['get', `/api/posts/${post}/comments`], ['get', `/api/comments/${comment}/replies`], ['post', `/api/posts/${post}/comments`],
    ['put', `/api/comments/${comment}/like`], ['delete', `/api/comments/${comment}`],
  ] as const;

  it('[009-AC14] a hidden and a missing post give the same answer', async () => {
    const comment = await write(owner, postId);
    await setPrivate(owner);
    for (const [post, of] of [[postId, comment.id], [MISSING, MISSING], ['%00', '%00']]) {
      for (const [method, path] of actions(post, of)) {
        const { body } = await reader[method](path, method === 'post' ? { text: 'text' } : undefined).expect(404);
        expect(body).toEqual({ error: { code: 'NOT_FOUND' } });
      }
    }
    expect(await db.comment.count()).toBe(1);
  });

  it('[009-AC14] an accepted follower of a private account reads and writes, a request is not enough', async () => {
    await setPrivate(owner);
    const ids = { followerId: reader.id, targetId: owner.id };
    await db.follow.create({ data: { ...ids, status: 'PENDING' } });
    await reader.post(`/api/posts/${postId}/comments`, { text: 'text' }).expect(404);
    await db.follow.updateMany({ data: { status: 'ACCEPTED' } });
    await write(reader, postId);
    expect(await commentsOf(reader, postId)).toMatchObject({ canReact: true, items: [{ text: 'text' }] });
  });

  it('[009-AC15] a save allows reading only', async () => {
    const comment = await write(owner, postId);
    await write(owner, postId, 'reply', comment.id);
    await reader.put(`/api/posts/${postId}/save`).expect(204);
    await setPrivate(owner);
    expect(await commentsOf(reader, postId)).toMatchObject({ ids: [comment.id], canReact: false });
    expect((await repliesOf(reader, comment.id)).ids).toHaveLength(1);
    for (const parentId of [undefined, comment.id, MISSING]) {
      const { body } = await reader.post(`/api/posts/${postId}/comments`, { text: 'text', parentId }).expect(403);
      expect(body).toEqual({ error: { code: 'FORBIDDEN' } });
    }
    await reader.put(`/api/comments/${comment.id}/like`).expect(403);
    expect([await db.comment.count(), await db.commentLike.count()]).toEqual([2, 0]);
  });

  it('[009-AC16] I can always remove my own comment and my own like', async () => {
    const [mine, other] = [await write(reader, postId), await write(owner, postId)];
    await putLike(reader, other.id);
    await setPrivate(owner);
    await reader.delete(`/api/comments/${other.id}/like`).expect(204);
    await reader.delete(`/api/comments/${mine.id}`).expect(204);
    expect(await db.commentLike.count()).toBe(0);
    expect((await commentsOf(owner, postId)).ids).toEqual([other.id]);
  });

  it('[009-AC17] a guest gets 401 everywhere', async () => {
    const { id } = await write(reader, postId);
    for (const [method, path] of actions(postId, id)) await request(app)[method](path).set('Origin', ORIGIN).expect(401);
    await request(app).delete(`/api/comments/${id}/like`).set('Origin', ORIGIN).expect(401);
    expect(await db.comment.count()).toBe(1);
  });
});

describe('likes', () => {
  it('[009-AC10] one like of one person, also with two requests at once', async () => {
    const { id } = await write(owner, postId);
    const reply = await write(owner, postId, 'reply', id);
    const path = `/api/comments/${id}/like`;
    const answers = await Promise.all([reader.put(path), reader.put(path)]);
    expect(answers.map((res) => res.status)).toEqual([204, 204]);
    await reader.put(path).expect(204);
    await owner.put(path).expect(204); // my own comment too
    await reader.put(`/api/comments/${reply.id}/like`).expect(204);
    expect((await commentsOf(reader, postId)).items[0]).toMatchObject({ counts: { likes: 2 }, viewer: { liked: true } });
    expect((await repliesOf(owner, id)).items[0]).toMatchObject({ counts: { likes: 1 }, viewer: { liked: false } });

    await reader.delete(path).expect(204);
    await reader.delete(path).expect(204);
    expect((await commentsOf(reader, postId)).items[0]).toMatchObject({ counts: { likes: 1 }, viewer: { liked: false } });
    await reader.delete(`/api/comments/${MISSING}/like`).expect(204);
    await reader.delete('/api/comments/%00/like').expect(204);
  });

  it('[009-AC10] a comment deleted at the moment of liking is not found', async () => {
    const { id } = await write(owner, postId);
    const createMany = async (args: Prisma.CommentLikeCreateManyArgs) => {
      await db.comment.delete({ where: { id } });
      return db.commentLike.createMany(args);
    };
    const findFirst = db.comment.findFirst.bind(db.comment);
    const slowDb = { post: db.post, comment: { findFirst }, commentLike: { createMany } } as unknown as PrismaClient;
    await expect(likeComment(slowDb, reader.id, id)).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });
});

describe('deleting', () => {
  it('[009-AC11] the writer and the owner of the post delete', async () => {
    const [first, second] = [await write(reader, postId), await write(reader, postId)];
    await reader.delete(`/api/comments/${first.id}`).expect(204);
    await owner.delete(`/api/comments/${second.id}`).expect(204);
    expect((await commentsOf(reader, postId)).ids).toEqual([]);
    await reader.delete(`/api/comments/${first.id}`).expect(404);
  });

  it('[009-AC12] replies and likes leave with the comment, a deleted reply takes nothing', async () => {
    const [comment, other] = [await write(owner, postId), await write(owner, postId)];
    const [first, second] = [await write(reader, postId, 'first', comment.id), await write(owner, postId, 'second', comment.id)];
    for (const { id } of [comment, first, other]) await putLike(reader, id);

    await reader.delete(`/api/comments/${first.id}`).expect(204);
    expect((await repliesOf(reader, comment.id)).ids).toEqual([second.id]);
    expect((await commentsOf(reader, postId)).ids).toHaveLength(2);

    await owner.delete(`/api/comments/${comment.id}`).expect(204);
    expect((await db.comment.findMany()).map((row) => row.id)).toEqual([other.id]);
    expect((await db.commentLike.findMany()).map((row) => row.commentId)).toEqual([other.id]);
  });

  it('[009-AC13] others get 403 and the site knows it', async () => {
    const stranger = await newUser('stranger');
    const comment = await write(stranger, postId);
    const reply = await write(reader, postId, 'reply', comment.id);
    // The writer of the comment may not delete the reply of another person.
    const { body } = await stranger.delete(`/api/comments/${reply.id}`).expect(403);
    expect(body).toEqual({ error: { code: 'FORBIDDEN' } });
    await reader.delete(`/api/comments/${comment.id}`).expect(403);
    expect(await db.comment.count()).toBe(2);
    const canDelete = async (user: TestUser) =>
      [...(await commentsOf(user, postId)).items, ...(await repliesOf(user, comment.id)).items].map(({ viewer }) => viewer.canDelete);
    expect(await canDelete(stranger)).toEqual([true, false]);
    expect(await canDelete(reader)).toEqual([false, true]);
    expect(await canDelete(owner)).toEqual([true, true]);
  });

  it('[009-AC8] the number of the post counts replies too', async () => {
    const count = async () => (await reader.get(`/api/posts/${postId}`).expect(200)).body.post.counts.comments;
    const [first, second] = [await write(reader, postId), await write(owner, postId)];
    for (const text of ['1', '2', '3']) await write(owner, postId, text, first.id);
    expect(await count()).toBe(5);
    await owner.delete(`/api/comments/${second.id}`).expect(204);
    expect(await count()).toBe(4);
    await owner.delete(`/api/comments/${first.id}`).expect(204);
    expect(await count()).toBe(0);
  });
});
