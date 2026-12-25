// Like посту: кто может, сколько их, повторы.
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client.js';
import { likePost } from '../src/modules/likes/likes.service.js';
import { app, db, newUser, ORIGIN, type TestUser } from './support/people.js';

const newPost = (author: TestUser) => db.post.create({ data: { authorId: author.id } });
const pathOf = (postId: string) => `/api/posts/${postId}/like`;
const setPrivate = (user: TestUser) => user.put('/api/me/privacy', { isPrivate: true }).expect(200);
const accept = (follower: TestUser, target: TestUser) =>
  db.follow.create({ data: { followerId: follower.id, targetId: target.id, status: 'ACCEPTED' } });

/** Что человек видит на странице поста. */
async function look(user: TestUser, postId: string) {
  const { body } = await user.get(`/api/posts/${postId}`).expect(200);
  return { likes: body.post.counts.likes, liked: body.post.viewer.liked };
}

beforeEach(async () => {
  await db.user.deleteMany();
});

describe('like of a post', () => {
  it('[008-AC1] a like is kept and counted, my own post too', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const post = await newPost(author);
    expect(await look(reader, post.id)).toEqual({ likes: 0, liked: false });
    await reader.put(pathOf(post.id)).expect(204);
    expect(await look(reader, post.id)).toEqual({ likes: 1, liked: true });
    expect(await look(author, post.id)).toEqual({ likes: 1, liked: false });
    await author.put(pathOf(post.id)).expect(204);
    expect(await look(author, post.id)).toEqual({ likes: 2, liked: true });
  });

  it('[008-AC1] a follower of a private account may like', async () => {
    const [author, follower] = [await newUser('author'), await newUser('follower')];
    const post = await newPost(author);
    await setPrivate(author);
    await accept(follower, author);
    await follower.put(pathOf(post.id)).expect(204);
    expect(await look(follower, post.id)).toEqual({ likes: 1, liked: true });
  });

  it('[008-AC2] taking a like back leaves the likes of others', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const post = await newPost(author);
    await author.put(pathOf(post.id)).expect(204);
    await reader.put(pathOf(post.id)).expect(204);
    await reader.delete(pathOf(post.id)).expect(204);
    expect(await look(reader, post.id)).toEqual({ likes: 1, liked: false });
    expect(await look(author, post.id)).toEqual({ likes: 1, liked: true });
  });

  it('[008-AC3] two likes at the same moment make one', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const post = await newPost(author);
    const path = pathOf(post.id);
    const answers = await Promise.all([reader.put(path), reader.put(path)]);
    expect(answers.map((res) => res.status)).toEqual([204, 204]);
    await reader.put(path).expect(204);
    expect(await look(reader, post.id)).toEqual({ likes: 1, liked: true });
    await reader.delete(path).expect(204);
    await reader.delete(path).expect(204);
    expect(await look(reader, post.id)).toEqual({ likes: 0, liked: false });
  });

  it('[008-AC4] a hidden and a missing post give the same answer', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const hidden = await newPost(author);
    await setPrivate(author);
    for (const id of [hidden.id, '00000000-0000-4000-8000-000000000000', 'no-such-post', '%00']) {
      const res = await reader.put(pathOf(id)).expect(404);
      expect(res.body).toEqual({ error: { code: 'NOT_FOUND' } });
    }
    expect(await db.postLike.count()).toBe(0);
  });

  it('[008-AC4] a post deleted at the moment of the like is also not found', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const post = await newPost(author);
    // Автор удаляет пост после проверки и до записи.
    const createMany = async (args: Prisma.PostLikeCreateManyArgs) => {
      await db.post.delete({ where: { id: post.id } });
      return db.postLike.createMany(args);
    };
    const slowDb = { post: db.post, postLike: { createMany } } as unknown as PrismaClient;
    await expect(likePost(slowDb, reader.id, post.id)).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });

  it('[008-AC5] a post seen only through a save cannot be liked', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const post = await newPost(author);
    await reader.put(`/api/posts/${post.id}/save`).expect(204);
    await setPrivate(author);
    const res = await reader.put(pathOf(post.id)).expect(403);
    expect(res.body).toEqual({ error: { code: 'FORBIDDEN' } });
    expect(await look(reader, post.id)).toEqual({ likes: 0, liked: false });
  });

  it('[008-AC6] my like can be taken back after the post is hidden', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const post = await newPost(author);
    await reader.put(pathOf(post.id)).expect(204);
    await setPrivate(author);
    await reader.delete(pathOf(post.id)).expect(204);
    expect(await db.postLike.count()).toBe(0);
    // Ответ ничего не говорит о посте.
    await reader.delete(pathOf('no-such-post')).expect(204);
    await reader.delete(pathOf('%00')).expect(204);
  });

  it('[008-AC7] a guest gets 401', async () => {
    const author = await newUser('author');
    const post = await newPost(author);
    await author.put(pathOf(post.id)).expect(204);
    await request(app).put(pathOf(post.id)).set('Origin', ORIGIN).expect(401);
    await request(app).delete(pathOf(post.id)).set('Origin', ORIGIN).expect(401);
    expect(await db.postLike.count()).toBe(1);
  });

  it('[008-AC8] the comments number has the replies', async () => {
    const author = await newUser('author');
    const post = await newPost(author);
    const write = (text: string, parentId?: string) => db.comment.create({ data: { postId: post.id, authorId: author.id, text, parentId } });
    const [first, second] = [await write('one'), await write('two')];
    await write('reply', first.id);
    await write('reply', first.id);
    await write('reply', second.id);
    const { body } = await author.get(`/api/posts/${post.id}`).expect(200);
    expect(body.post.counts.comments).toBe(5);
  });
});
