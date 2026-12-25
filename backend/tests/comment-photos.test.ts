// Photos inside comments: who may send them, who may see them, and when they are removed.
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { removeForgottenFiles } from '../src/modules/media/media.cleaner.js';
import { db, newUser, png, setAvatar, upload, uploadVideo, type TestUser } from './support/people.js';
import { follow, open, send, setPrivate } from './support/talk.js';

let owner: TestUser;
let reader: TestUser;
let stranger: TestUser;
let postId: string;
beforeEach(async () => {
  await db.conversation.deleteMany();
  await db.user.deleteMany();
  [owner, reader, stranger] = [await newUser('owner'), await newUser('reader'), await newUser('stranger')];
  postId = (await db.post.create({ data: { authorId: owner.id } })).id;
});

const photo = async (user: TestUser) => (await upload(user, png()).expect(201)).body.media.id as string;
const write = (user: TestUser, body: object) => user.post(`/api/posts/${postId}/comments`, body);
const commentsOf = async (user: TestUser) => (await user.get(`/api/posts/${postId}/comments`).expect(200)).body.items;
const statusOf = async (user: TestUser, mediaId: string) => (await user.get(`/api/media/${mediaId}`)).status;

/** Writes a comment with a new photo and gives the ids of both. */
async function writePhoto(user: TestUser, body: object = { text: '' }) {
  const mediaId = await photo(user);
  const res = await write(user, { ...body, mediaId }).expect(201);
  return { mediaId, id: res.body.comment.id as string };
}

describe('writing', () => {
  it('[009-AC23] a comment and a reply keep their photo with its size, the text may be empty', async () => {
    const main = await writePhoto(reader, { text: ' look ' });
    const reply = await writePhoto(owner, { text: ' ', parentId: main.id });
    const [comment] = await commentsOf(stranger);
    expect(comment).toMatchObject({ text: 'look', photo: { url: `/api/media/${main.mediaId}`, width: 100, height: 80 } });
    const { body } = await stranger.get(`/api/comments/${main.id}/replies`).expect(200);
    expect(body.items).toMatchObject([{ text: '', photo: { url: `/api/media/${reply.mediaId}` } }]);
  });

  it('[009-AC23] the text can be left out only with a photo, its limit stays', async () => {
    const mediaId = await photo(reader);
    await write(reader, { mediaId, text: 'a'.repeat(501) }).expect(400);
    for (const body of [{}, { text: ' ' }]) {
      expect((await write(reader, body).expect(400)).body.error.fields).toEqual({ text: 'REQUIRED' });
    }
    expect((await write(reader, { mediaId }).expect(201)).body.comment.text).toBe('');
  });

  it('[009-AC23] a video, a used file and a file of another person are refused, no comment appears', async () => {
    const inPost = await photo(reader);
    await reader.post('/api/posts', { caption: '', mediaIds: [inPost] }).expect(201);
    const inStory = await photo(reader);
    await reader.post('/api/stories', { mediaId: inStory }).expect(201);
    const inMessage = await photo(reader);
    await send(reader, await open(reader, owner), { mediaId: inMessage }).expect(201);
    const { mediaId: inComment } = await writePhoto(reader);
    const video = (await uploadVideo(reader)).body.media.id;

    for (const mediaId of [inPost, inStory, inMessage, inComment, video, await setAvatar(reader), await photo(owner), randomUUID()]) {
      const { body } = await write(reader, { text: 'hi', mediaId }).expect(400);
      expect(body.error).toEqual({ code: 'VALIDATION_ERROR', fields: { mediaId: 'INVALID' } });
    }
    expect(await db.comment.count()).toBe(1);
  });

  it('[009-AC23] the photo of a comment goes nowhere else', async () => {
    const { mediaId } = await writePhoto(reader);
    await reader.put('/api/me/avatar', { mediaId }).expect(404);
    await reader.post('/api/posts', { caption: '', mediaIds: [mediaId] }).expect(400);
    await reader.post('/api/stories', { mediaId }).expect(400);
    await send(reader, await open(reader, owner), { mediaId }).expect(400);
  });

  it('[009-AC23] one photo sent twice at the same moment makes one comment', async () => {
    const mediaId = await photo(reader);
    const answers = await Promise.all([1, 2, 3].map(() => write(reader, { text: '', mediaId })));
    expect(answers.map((res) => res.status).sort()).toEqual([201, 400, 400]);
    expect(await db.comment.count()).toBe(1);
  });
});

describe('seeing', () => {
  it('[009-AC24] whoever sees the comment sees its photo', async () => {
    await follow(reader, owner);
    const { mediaId } = await writePhoto(reader);
    expect(await statusOf(stranger, mediaId)).toBe(200);
    await setPrivate(owner);
    expect(await Promise.all([owner, reader, stranger].map((user) => statusOf(user, mediaId)))).toEqual([200, 200, 404]);
  });

  it('[009-AC24] a block hides the photo together with the comment, also of a reply below it', async () => {
    const main = await writePhoto(reader);
    const reply = await writePhoto(owner, { text: '', parentId: main.id });
    await stranger.put(`/api/users/${reader.id}/block`).expect(204);
    expect(await statusOf(stranger, main.mediaId)).toBe(404);
    expect(await statusOf(stranger, reply.mediaId)).toBe(404);
    expect(await statusOf(owner, main.mediaId)).toBe(200);
  });

  it('[009-AC24] the admin sees the photo of a hidden comment only after a report', async () => {
    const admin = await newUser('admin');
    await db.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });
    const { id, mediaId } = await writePhoto(reader);
    await setPrivate(owner);
    expect(await statusOf(admin, mediaId)).toBe(404);
    await owner.post('/api/reports', { kind: 'COMMENT', id, reason: 'ABUSE' }).expect(204);
    expect(await statusOf(admin, mediaId)).toBe(200);
    const { body } = await admin.get('/api/admin/reports?box=new').expect(200);
    expect(body.items[0].comment).toEqual({ id, text: '', photo: { url: `/api/media/${mediaId}`, width: 100, height: 80 } });
  });

  it('[009-AC25] a photo without a text gives a notification without a text', async () => {
    await writePhoto(reader);
    const { body } = await owner.get('/api/me/notifications').expect(200);
    expect(body.items).toMatchObject([{ type: 'COMMENT', text: null }]);
  });
});

describe('removing', () => {
  it('[009-AC24] a deleted comment takes its photo and the photos of its replies', async () => {
    const main = await writePhoto(reader);
    await writePhoto(owner, { text: '', parentId: main.id });
    await reader.delete(`/api/comments/${main.id}`).expect(204);
    expect(await db.media.count()).toBe(0);
  });

  it('[009-AC24] the cleaner removes forgotten files, but not the photos of comments', async () => {
    const { mediaId } = await writePhoto(reader);
    await photo(reader);
    expect(await removeForgottenFiles(db, new Date(Date.now() + 48 * 60 * 60 * 1000))).toBe(1);
    expect(await statusOf(owner, mediaId)).toBe(200);
  });
});
