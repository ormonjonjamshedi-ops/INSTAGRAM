// Saved posts: who may still see them after the account becomes private.
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { canReactToPost, canViewPost } from '../src/core/access.js';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client.js';
import { savePost } from '../src/modules/saves/saves.service.js';
import { app, db, newUser, ORIGIN, png, upload, type TestUser } from './support/people.js';

/** A post with one photo. Returns the id of the post and the address of the photo. */
async function newPost(author: TestUser) {
  const { body } = await upload(author, png());
  const post = await db.post.create({ data: { authorId: author.id, media: { connect: { id: body.media.id } } } });
  return { id: post.id, photo: `/api/media/${body.media.id}` };
}
const save = (user: TestUser, postId: string) => db.savedPost.create({ data: { userId: user.id, postId } });
const setPrivate = (user: TestUser, isPrivate: boolean) => user.put('/api/me/privacy', { isPrivate }).expect(200);
const accept = (follower: TestUser, target: TestUser) =>
  db.follow.create({ data: { followerId: follower.id, targetId: target.id, status: 'ACCEPTED' } });

beforeEach(async () => {
  await db.user.deleteMany();
});

describe('an account that became private', () => {
  it('[010-AC10] a post saved before closing stays visible with its files', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const [saved, other] = [await newPost(author), await newPost(author)];
    await save(reader, saved.id);
    await setPrivate(author, true);

    expect(await canViewPost(db, reader.id, saved.id)).toBe(true);
    await reader.get(saved.photo).expect(200);
    // The other posts of the same person are hidden.
    expect(await canViewPost(db, reader.id, other.id)).toBe(false);
    await reader.get(other.photo).expect(404);
  });

  it('[010-AC10] closing touches only the posts of this person', async () => {
    const [author, friend, reader] = [await newUser('author'), await newUser('friend'), await newUser('reader')];
    const post = await newPost(friend);
    await save(reader, post.id);
    await setPrivate(author, true);
    expect(await db.savedPost.findFirstOrThrow()).toMatchObject({ postId: post.id, keepVisible: false });
  });

  it('[010-AC11] a removed follower loses a post saved after closing', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const post = await newPost(author);
    await setPrivate(author, true);
    await accept(reader, author);
    await save(reader, post.id);
    expect(await canViewPost(db, reader.id, post.id)).toBe(true);

    await author.delete(`/api/me/followers/${reader.id}`).expect(204);
    expect(await canViewPost(db, reader.id, post.id)).toBe(false);
    await reader.get(post.photo).expect(404);
  });

  it('[010-AC12] the last closing counts, closing a closed account changes nothing', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const post = await newPost(author);
    await setPrivate(author, true);
    await save(reader, post.id); // saved after closing

    await setPrivate(author, true); // it is closed already
    expect(await canViewPost(db, reader.id, post.id)).toBe(false);

    await setPrivate(author, false);
    await setPrivate(author, true); // a new closing, the post was saved before it
    expect(await canViewPost(db, reader.id, post.id)).toBe(true);
  });

  it('[010-AC13] a save does not allow likes and comments', async () => {
    const [author, reader, follower] = [await newUser('author'), await newUser('reader'), await newUser('follower')];
    const post = await newPost(author);
    await save(reader, post.id);
    await accept(follower, author);
    expect(await canReactToPost(db, reader.id, post.id)).toBe(true); // the account is open

    await setPrivate(author, true);
    expect(await canViewPost(db, reader.id, post.id)).toBe(true);
    expect(await canReactToPost(db, reader.id, post.id)).toBe(false);
    expect(await canReactToPost(db, follower.id, post.id)).toBe(true);
    expect(await canReactToPost(db, author.id, post.id)).toBe(true);
    expect(await canReactToPost(db, author.id, 'no-such-post')).toBe(false);
  });

  it('[010-AC14] the save of one person gives nothing to others', async () => {
    const [author, reader, stranger] = [await newUser('author'), await newUser('reader'), await newUser('stranger')];
    const post = await newPost(author);
    await save(reader, post.id);
    await setPrivate(author, true);
    expect(await canViewPost(db, stranger.id, post.id)).toBe(false);
    await stranger.get(post.photo).expect(404);
  });
});

describe('saving a post', () => {
  const rows = (user: TestUser) => db.savedPost.findMany({ where: { userId: user.id } });

  it('[010-AC1] a saved post is kept, my own post too', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const post = await newPost(author);
    await reader.put(`/api/posts/${post.id}/save`).expect(204);
    await author.put(`/api/posts/${post.id}/save`).expect(204);
    expect(await rows(reader)).toMatchObject([{ postId: post.id, keepVisible: false }]);
    expect(await rows(author)).toMatchObject([{ postId: post.id }]);
  });

  it('[010-AC2] a removed post leaves only my list', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const post = await newPost(author);
    await save(reader, post.id);
    await save(author, post.id);
    await reader.delete(`/api/posts/${post.id}/save`).expect(204);
    expect(await rows(reader)).toEqual([]);
    expect(await rows(author)).toHaveLength(1);
    expect(await db.post.count()).toBe(1);
  });

  it('[010-AC3] saving twice keeps one row and the first date', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const post = await newPost(author);
    const path = `/api/posts/${post.id}/save`;
    // Two presses at the same moment.
    const answers = await Promise.all([reader.put(path), reader.put(path)]);
    expect(answers.map((res) => res.status)).toEqual([204, 204]);

    const createdAt = new Date('2026-01-01T00:00:00Z');
    await db.savedPost.updateMany({ data: { createdAt, keepVisible: true } });
    await reader.put(path).expect(204);
    expect(await rows(reader)).toEqual([{ userId: reader.id, postId: post.id, createdAt, keepVisible: true }]);

    await reader.delete(path).expect(204);
    await reader.delete(path).expect(204);
  });

  it('[010-AC4] a hidden and a missing post give the same answer', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const hidden = await newPost(author);
    await setPrivate(author, true);
    const missing = '00000000-0000-4000-8000-000000000000';
    for (const id of [hidden.id, missing, 'no-such-post', '%00']) {
      const res = await reader.put(`/api/posts/${id}/save`).expect(404);
      expect(res.body).toEqual({ error: { code: 'NOT_FOUND' } });
    }
    expect(await rows(reader)).toEqual([]);
    // Removing says nothing about the post.
    await reader.delete(`/api/posts/${hidden.id}/save`).expect(204);
    await reader.delete(`/api/posts/${missing}/save`).expect(204);
    await reader.delete('/api/posts/%00/save').expect(204);
  });

  it('[010-AC4] a post deleted at the moment of saving is also not found', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const post = await newPost(author);
    // The author deletes the post after the check and before the save.
    const createMany = async (args: Prisma.SavedPostCreateManyArgs) => {
      await db.post.delete({ where: { id: post.id } });
      return db.savedPost.createMany(args);
    };
    const slowDb = { post: db.post, savedPost: { createMany } } as unknown as PrismaClient;
    await expect(savePost(slowDb, reader.id, post.id)).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });

  it('[010-AC5] a guest gets 401 everywhere', async () => {
    const author = await newUser('author');
    const post = await newPost(author);
    const path = `/api/posts/${post.id}/save`;
    await save(author, post.id);
    await request(app).put(path).set('Origin', ORIGIN).expect(401);
    await request(app).delete(path).set('Origin', ORIGIN).expect(401);
    expect(await db.savedPost.count()).toBe(1);
  });

  it('[010-AC14] after removing the save the post is hidden again', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const post = await newPost(author);
    const path = `/api/posts/${post.id}/save`;
    await reader.put(path).expect(204);
    await setPrivate(author, true);
    await reader.put(path).expect(204); // it is saved already, nothing changes
    await reader.get(post.photo).expect(200);

    await reader.delete(path).expect(204);
    await reader.get(post.photo).expect(404);
    await reader.put(path).expect(404);
  });
});

describe('my saved posts', () => {
  const list = async (user: TestUser, query = '') => {
    const { body } = await user.get(`/api/me/saved${query}`).expect(200);
    return { ids: body.items.map((post: { id: string }) => post.id) as string[], items: body.items, nextCursor: body.nextCursor as string | null };
  };
  /** Posts that the reader saved one after another. The first one is the oldest save. */
  async function savedPosts(author: TestUser, reader: TestUser, count: number) {
    const ids: string[] = [];
    for (let i = 0; i < count; i += 1) {
      // The dates of the posts go the other way: the list must look at the date of the save.
      const post = await db.post.create({ data: { authorId: author.id, createdAt: new Date(2026, 0, 28 - i) } });
      await db.savedPost.create({ data: { userId: reader.id, postId: post.id, createdAt: new Date(2026, 5, 1 + i) } });
      ids.push(post.id);
    }
    return ids;
  }

  it('[010-AC1] [010-AC2] a post appears after saving and leaves after removing', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const post = await newPost(author);
    expect(await list(reader)).toEqual({ ids: [], items: [], nextCursor: null });
    await reader.put(`/api/posts/${post.id}/save`).expect(204);
    const { items } = await list(reader);
    expect(items).toMatchObject([{ id: post.id, author: { username: 'author' }, viewer: { saved: true }, media: [{ url: post.photo }] }]);
    await reader.delete(`/api/posts/${post.id}/save`).expect(204);
    expect((await list(reader)).ids).toEqual([]);
  });

  it('[010-AC5] a guest gets no list', async () => {
    await request(app).get('/api/me/saved').expect(401);
  });

  it('[010-AC6] newest saved first, ten at a time', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const newestFirst = (await savedPosts(author, reader, 12)).reverse();
    const first = await list(reader);
    expect(first.ids).toEqual(newestFirst.slice(0, 10));
    const second = await list(reader, `?cursor=${first.nextCursor}`);
    expect(second).toMatchObject({ ids: newestFirst.slice(10), nextCursor: null });
    await reader.get('/api/me/saved?cursor=wrong').expect(400);
  });

  it('[010-AC6] posts saved in the same moment are neither lost nor repeated', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const ids = await savedPosts(author, reader, 5);
    await db.savedPost.updateMany({ data: { createdAt: new Date(2026, 5, 1) } });
    const first = await list(reader, '?limit=3');
    const second = await list(reader, `?limit=3&cursor=${first.nextCursor}`);
    expect([...first.ids, ...second.ids].sort()).toEqual([...ids].sort());
  });

  it('[010-AC7] nobody else gets my list', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    await savedPosts(author, reader, 1);
    expect((await list(author)).ids).toEqual([]); // the author does not see who saved the post
    await author.get('/api/users/reader/saved').expect(404);
  });

  it('[010-AC8] hidden posts are skipped, the page stays full, they come back with the right', async () => {
    const [author, closed, reader] = [await newUser('author'), await newUser('closed'), await newUser('reader')];
    const visible = await savedPosts(author, reader, 11);
    const hidden = await newPost(closed);
    await setPrivate(closed, true);
    await save(reader, hidden.id); // the newest save

    const first = await list(reader);
    expect(first.ids).toEqual([...visible].reverse().slice(0, 10));
    expect(first.nextCursor).not.toBeNull();

    await accept(reader, closed);
    expect((await list(reader)).ids[0]).toBe(hidden.id);
    await db.post.delete({ where: { id: hidden.id } });
    expect((await list(reader)).ids).toEqual(first.ids);
  });

  it('[010-AC10] [010-AC11] after closing only the posts saved before it stay', async () => {
    const [author, reader] = [await newUser('author'), await newUser('reader')];
    const [before, after] = [await newPost(author), await newPost(author)];
    await save(reader, before.id);
    await setPrivate(author, true);
    await accept(reader, author);
    await save(reader, after.id);
    expect((await list(reader)).ids).toEqual([after.id, before.id]);

    await author.delete(`/api/me/followers/${reader.id}`).expect(204);
    expect((await list(reader)).ids).toEqual([before.id]);
    await reader.get(`/api/posts/${before.id}`).expect(200);
    await reader.get(`/api/posts/${after.id}`).expect(404);
  });
});
