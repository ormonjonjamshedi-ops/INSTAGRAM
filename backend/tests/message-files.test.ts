// Posts, photos and videos inside messages: who may send them and who may see them.
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { removeForgottenFiles } from '../src/modules/media/media.cleaner.js';
import { db, newUser, PASSWORD, png, setAvatar, upload, uploadVideo, type TestUser } from './support/people.js';
import { box, follow, messages, open, send, setPrivate, write } from './support/talk.js';

let anna: TestUser;
let bobur: TestUser;
let vera: TestUser;
beforeEach(async () => {
  await db.conversation.deleteMany();
  await db.user.deleteMany();
  [anna, bobur, vera] = [await newUser('anna'), await newUser('bobur'), await newUser('vera')];
});

const photo = async (user: TestUser) => (await upload(user, png()).expect(201)).body.media.id as string;

async function newPost(author: TestUser, caption = 'my post') {
  const mediaIds = [(await uploadVideo(author)).body.media.id, await photo(author)];
  const { body } = await author.post('/api/posts', { caption, mediaIds }).expect(201);
  return { id: body.post.id as string, mediaIds };
}

/** Sends a photo and gives its id and the id of the message. */
async function sendPhoto(user: TestUser, talk: string) {
  const mediaId = await photo(user);
  const { body } = await send(user, talk, { mediaId }).expect(201);
  return { mediaId, messageId: body.message.id as string };
}

it('[013-AC9] files sent to two people at the same moment both arrive', async () => {
  const talks = [await open(anna, bobur), await open(anna, vera)];
  for (let i = 0; i < 6; i += 1) {
    const files = [await photo(anna), await photo(anna)];
    const answers = await Promise.all(talks.map((talk, j) => send(anna, talk, { mediaId: files[j] })));
    expect(answers.map((res) => res.status)).toEqual([201, 201]);
  }
});

describe('a post in a message', () => {
  it('[013-AC13] [013-AC14] both see the author, the first file and the text', async () => {
    const post = await newPost(vera, 'Субҳ');
    const talk = await open(anna, bobur);
    const { body } = await send(anna, talk, { postId: post.id }).expect(201);
    const view = {
      id: post.id, caption: 'Субҳ', cover: { kind: 'VIDEO', url: `/api/media/${post.mediaIds[0]}` }, isReel: false, // a video and a photo
      author: { id: vera.id, username: 'vera', fullName: 'Name vera', avatarUrl: null },
    };
    expect(body.message).toMatchObject({ kind: 'POST', text: null, file: null, post: view });
    expect((await messages(bobur, talk)).items[0].post).toEqual(view);
  });

  it('[015-AC34] a post with only one video is marked as a reel', async () => {
    const mediaIds = [(await uploadVideo(vera)).body.media.id, await photo(vera)];
    const talk = await open(anna, bobur);
    const marks = [];
    for (const id of mediaIds) {
      const { body } = await vera.post('/api/posts', { caption: '', mediaIds: [id] }).expect(201);
      marks.push((await send(anna, talk, { postId: body.post.id }).expect(201)).body.message.post.isReel);
    }
    expect(marks).toEqual([true, false]);
  });

  it('[013-AC13] a post that I cannot see and a missing one are refused the same way', async () => {
    const post = await newPost(vera);
    await setPrivate(vera);
    const talk = await open(anna, bobur);
    const [hidden, missing] = [await send(anna, talk, { postId: post.id }), await send(anna, talk, { postId: randomUUID() })];
    expect(hidden.status).toBe(400);
    expect(hidden.body).toEqual(missing.body);
    expect((await messages(anna, talk)).items).toEqual([]);
  });

  it('[013-AC14] a reader without the right and a deleted post look the same', async () => {
    const post = await newPost(vera, 'only for friends');
    await follow(anna, vera);
    await setPrivate(vera);
    const talk = await open(anna, bobur);
    await send(anna, talk, { postId: post.id }).expect(201);

    const seenBy = async (user: TestUser) => (await messages(user, talk)).items[0];
    expect((await seenBy(anna)).post.id).toBe(post.id);
    const hidden = await seenBy(bobur);
    expect(hidden).toMatchObject({ kind: 'POST', post: null });
    expect(JSON.stringify((await box(bobur, 'requests')).items)).not.toContain('only for friends');

    // The right is checked every time, not once.
    await follow(bobur, vera);
    await vera.post(`/api/me/follow-requests/${bobur.id}/accept`);
    await setPrivate(vera, false);
    expect((await seenBy(bobur)).post.id).toBe(post.id);

    await vera.delete(`/api/posts/${post.id}`).expect(204);
    expect(await seenBy(bobur)).toEqual({ ...hidden, isMine: false });
    expect(await seenBy(anna)).toMatchObject({ kind: 'POST', post: null });
  });
});

describe('a photo or a video in a message', () => {
  it('[013-AC9] one message has one file with its size', async () => {
    const talk = await open(anna, bobur);
    const video = (await uploadVideo(anna)).body.media.id;
    await send(anna, talk, { mediaId: video }).expect(201);
    const { mediaId } = await sendPhoto(anna, talk);
    const { items } = await messages(bobur, talk);
    expect(items[0]).toMatchObject({ kind: 'FILE', text: null, post: null });
    expect(items[0].file).toEqual({ id: mediaId, kind: 'IMAGE', url: `/api/media/${mediaId}`, width: 100, height: 80, durationSec: null });
    expect(items[1].file).toMatchObject({ kind: 'VIDEO', width: 1280, height: 720, durationSec: 12.5 });
  });

  it('[013-AC9] a file that is not mine or already used is refused', async () => {
    const talk = await open(anna, bobur);
    const used = [await photo(bobur), await setAvatar(anna), (await newPost(anna)).mediaIds[0]!, (await sendPhoto(anna, talk)).mediaId, randomUUID()];
    for (const mediaId of used) await send(anna, talk, { mediaId }).expect(400);
    expect((await messages(anna, talk)).items).toHaveLength(1);
  });

  it('[013-AC9] a message has exactly one of text, file and post', async () => {
    const talk = await open(anna, bobur);
    const mediaId = await photo(anna);
    for (const body of [{}, { mediaId, text: 'hi' }, { mediaId, postId: randomUUID() }, { mediaId: '1' }]) await send(anna, talk, body).expect(400);
  });

  it('[013-AC8] the same file message sent twice is written once', async () => {
    const talk = await open(anna, bobur);
    const body = { id: randomUUID(), mediaId: await photo(anna) };
    const [first, second] = [await send(anna, talk, body), await send(anna, talk, body)];
    expect([first.status, second.status]).toEqual([201, 201]);
    expect(second.body).toEqual(first.body);
  });

  it('[013-AC9] a file of a message cannot become an avatar or a part of a post', async () => {
    const { mediaId } = await sendPhoto(anna, await open(anna, bobur));
    await anna.put('/api/me/avatar', { mediaId }).expect(404);
    await anna.post('/api/posts', { caption: '', mediaIds: [mediaId] }).expect(400);
  });

  it('[013-AC9] [012-AC4] a file is either in a message or in a story', async () => {
    const talk = await open(anna, bobur);
    const { mediaId } = await sendPhoto(anna, talk);
    await anna.post('/api/stories', { mediaId }).expect(400);
    const inStory = await photo(anna);
    await anna.post('/api/stories', { mediaId: inStory }).expect(201);
    await send(anna, talk, { mediaId: inStory }).expect(400);
  });

  it('[013-AC15] only the people who see the message get the file', async () => {
    const talk = await open(anna, bobur);
    const { mediaId } = await sendPhoto(anna, talk);
    const statuses = async () => Promise.all([anna, bobur, vera].map(async (user) => (await user.get(`/api/media/${mediaId}`)).status));
    expect(await statuses()).toEqual([200, 200, 404]);
    await bobur.post(`/api/conversations/${talk}/decline`).expect(204);
    expect(await statuses()).toEqual([200, 404, 404]);
    await write(bobur, talk); // he changes his mind, but the old messages stay hidden
    expect(await statuses()).toEqual([200, 404, 404]);
  });

  it('[013-AC26] deleting the message removes the file', async () => {
    const { mediaId, messageId } = await sendPhoto(anna, await open(anna, bobur));
    await anna.delete(`/api/messages/${messageId}`).expect(204);
    await anna.get(`/api/media/${mediaId}`).expect(404);
    expect(await db.media.count()).toBe(0);
  });

  it('[013-AC28] [013-AC38] the file stays after its owner leaves, and goes with the last person', async () => {
    const talk = await open(anna, bobur);
    const { mediaId } = await sendPhoto(anna, talk);
    await photo(anna); // not used in any message
    await anna.delete('/api/me', { password: PASSWORD }).expect(204);
    await bobur.get(`/api/media/${mediaId}`).expect(200);
    await vera.get(`/api/media/${mediaId}`).expect(404);
    expect(await db.media.count()).toBe(1);
    await bobur.delete('/api/me', { password: PASSWORD }).expect(204);
    expect([await db.media.count(), await db.conversation.count(), await db.message.count()]).toEqual([0, 0, 0]);
  });

  it('[013-AC38] the cleaner removes forgotten files, but not the files of messages', async () => {
    const { mediaId } = await sendPhoto(anna, await open(anna, bobur));
    await photo(anna);
    expect(await removeForgottenFiles(db, new Date(Date.now() + 48 * 60 * 60 * 1000))).toBe(1);
    await bobur.get(`/api/media/${mediaId}`).expect(200);
  });
});
