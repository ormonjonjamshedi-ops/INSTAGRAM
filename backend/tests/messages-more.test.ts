// Muting, deleting a conversation from my list and forwarding.
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, newUser, png, upload, uploadVideo, type TestUser } from './support/people.js';
import { box, counts, follow, messages, open, see, send, setPrivate, write } from './support/talk.js';
import { sound, uploadVoice } from './support/voice.js';

let anna: TestUser;
let bobur: TestUser;
let vera: TestUser;
beforeEach(async () => {
  await db.conversation.deleteMany();
  await db.user.deleteMany();
  [anna, bobur, vera] = [await newUser('anna'), await newUser('bobur'), await newUser('vera')];
});

const photo = async (user: TestUser) => (await upload(user, png()).expect(201)).body.media.id as string;
const mute = (user: TestUser, talk: string) => user.put(`/api/conversations/${talk}/mute`);
const unmute = (user: TestUser, talk: string) => user.delete(`/api/conversations/${talk}/mute`);
const clear = (user: TestUser, talk: string) => user.delete(`/api/conversations/${talk}`);
const read = (user: TestUser, talk: string, number: number) => user.put(`/api/conversations/${talk}/read`, { number }).expect(204);

/** A usual conversation: both people have written. */
async function newTalk(user = anna, other = bobur) {
  const talk = await open(user, other);
  await write(user, talk, 'first');
  await write(other, talk, 'second');
  return talk;
}
async function newGroup(...people: TestUser[]) {
  const { body } = await anna.post('/api/conversations/groups', { id: randomUUID(), name: 'Three', userIds: people.map(({ id }) => id) }).expect(201);
  return body.conversation.id as string;
}

describe('muting', () => {
  it('[033-AC4] a message still comes, but the number in the menu does not count it', async () => {
    const [talk, group] = [await newTalk(), await newGroup(bobur, vera)];
    await read(bobur, group, (await messages(bobur, group)).items[0].number);
    for (const id of [talk, group]) await mute(bobur, id).expect(204);
    await write(anna, talk, 'quiet');
    await write(anna, group, 'quiet too');

    expect(await counts(bobur)).toEqual({ unread: 0, requests: 0 });
    expect((await box(bobur)).items).toMatchObject([
      { id: group, isMuted: true, isUnread: true, last: { text: 'quiet too' } },
      { id: talk, isMuted: true, isUnread: true, last: { text: 'quiet' } },
    ]);
    await unmute(bobur, talk).expect(204);
    expect(await counts(bobur)).toEqual({ unread: 1, requests: 0 });
  });

  it('[033-AC5] only I know about it, a second press changes nothing', async () => {
    const talk = await newTalk();
    const before = await see(anna, talk);
    await mute(bobur, talk).expect(204);
    await mute(bobur, talk).expect(204);
    expect(await see(anna, talk)).toEqual(before);
    expect((await see(bobur, talk)).isMuted).toBe(true);
    await unmute(bobur, talk).expect(204);
    await unmute(bobur, talk).expect(204);
    expect((await see(bobur, talk)).isMuted).toBe(false);
  });

  it('[033-AC5] a stranger gets 404', async () => {
    const talk = await newTalk();
    for (const call of [mute(vera, talk), unmute(vera, talk), clear(vera, talk), mute(anna, 'missing')]) await call.expect(404);
  });
});

describe('deleting a conversation from my list', () => {
  it('[033-AC6] it is hidden only from me, the other person sees no difference', async () => {
    const talk = await newTalk();
    const mine = await write(anna, talk, 'have you seen it?');
    await read(bobur, talk, mine.number);
    const before = { chat: await see(anna, talk), messages: await messages(anna, talk) };
    expect(before.chat.seenId).toBe(mine.id);

    await clear(bobur, talk).expect(204);
    expect((await box(bobur)).ids).toEqual([]);
    expect((await messages(bobur, talk)).items).toEqual([]);
    expect(await counts(bobur)).toEqual({ unread: 0, requests: 0 });
    expect({ chat: await see(anna, talk), messages: await messages(anna, talk) }).toEqual(before); // "seen" stays too
  });

  it('[033-AC7] a new message brings it back without the old ones', async () => {
    const talk = await newTalk();
    await clear(bobur, talk).expect(204);
    await write(anna, talk, 'new');
    expect((await box(bobur)).ids).toEqual([talk]);
    expect((await messages(bobur, talk)).texts).toEqual(['new']);
    expect(await counts(bobur)).toEqual({ unread: 1, requests: 0 });
    expect((await messages(anna, talk)).texts).toEqual(['new', 'second', 'first']);
  });

  it('[033-AC7] my own new message brings it back too, in the same conversation', async () => {
    const talk = await newTalk();
    await clear(bobur, talk).expect(204);
    expect(await open(bobur, anna)).toBe(talk);
    await write(bobur, talk, 'it is me again');
    expect((await messages(bobur, talk)).texts).toEqual(['it is me again']);
    expect((await box(anna)).ids).toEqual([talk]); // and it is not a request for her
  });

  it('[033-AC7] the old files are closed for me, also my own ones, but not for the other person', async () => {
    const talk = await newTalk();
    const files = [await photo(anna), await photo(bobur)];
    await send(anna, talk, { mediaId: files[0] }).expect(201);
    await send(bobur, talk, { mediaId: files[1] }).expect(201);
    await clear(bobur, talk).expect(204);
    for (const file of files) {
      await bobur.get(`/api/media/${file}`).expect(404);
      await anna.get(`/api/media/${file}`).expect(200);
    }
  });

  it('[033-AC7] a hidden message takes no reaction from me', async () => {
    const talk = await newTalk();
    const old = await write(anna, talk, 'old');
    await clear(bobur, talk).expect(204);
    await bobur.put(`/api/messages/${old.id}/reaction`, { emoji: '👍' }).expect(404);
  });

  it('[033-AC6] a group and a request cannot be deleted like this', async () => {
    const group = await newGroup(bobur, vera);
    await clear(bobur, group).expect(403);
    const request = await open(anna, vera);
    await write(anna, request, 'hello');
    await clear(vera, request).expect(403);
    expect((await box(vera, 'requests')).ids).toEqual([request]);
  });
});

describe('forwarding', () => {
  /** Bobur writes to Anna, and she sends it to Vera. */
  async function twoTalks() {
    return { from: await newTalk(), to: await newTalk(anna, vera) };
  }
  const forward = (user: TestUser, talk: string, forwardId: string, id: string = randomUUID()) => send(user, talk, { id, forwardId });
  const newest = async (user: TestUser, talk: string) => (await messages(user, talk)).items[0];
  const file = async (user: TestUser, talk: string, mediaId: string) => (await send(user, talk, { mediaId }).expect(201)).body.message;

  it('[033-AC8] a text comes with the mark and without the first author', async () => {
    const { from, to } = await twoTalks();
    const secret = await write(bobur, from, 'the words');
    const { body } = await forward(anna, to, secret.id).expect(201);
    expect(body.message).toMatchObject({ kind: 'TEXT', text: 'the words', isForwarded: true, isMine: true });
    const got = await newest(vera, to);
    expect(got).toMatchObject({ kind: 'TEXT', text: 'the words', isForwarded: true, sender: { username: 'anna' } });
    expect(JSON.stringify(got)).not.toMatch(/bobur|Name bobur/);
    expect(JSON.stringify(got)).not.toContain(secret.id);
    expect((await newest(anna, from)).isForwarded).toBe(false);
  });

  it('[033-AC8] a photo, a video, a post and a story', async () => {
    const { from, to } = await twoTalks();
    const [image, video] = [await file(bobur, from, await photo(bobur)), await file(bobur, from, (await uploadVideo(bobur)).body.media.id)];
    for (const source of [image, video]) {
      await forward(anna, to, source.id).expect(201);
      const got = await newest(vera, to);
      expect(got.file).toMatchObject({ kind: source.file.kind, width: source.file.width, height: source.file.height, durationSec: source.file.durationSec });
      expect(got.file.id).not.toBe(source.file.id); // it is a copy
      const [one, two] = [await bobur.get(source.file.url).expect(200), await vera.get(got.file.url).expect(200)];
      expect(Buffer.compare(one.body, two.body)).toBe(0);
      await vera.get(source.file.url).expect(404);
    }
    const post = (await bobur.post('/api/posts', { caption: 'my post', mediaIds: [await photo(bobur)] }).expect(201)).body.post;
    await send(bobur, from, { postId: post.id }).expect(201);
    await forward(anna, to, (await newest(anna, from)).id).expect(201);
    expect(await newest(vera, to)).toMatchObject({ kind: 'POST', post: { id: post.id }, isForwarded: true });

    const story = (await bobur.post('/api/stories', { mediaId: await photo(bobur) }).expect(201)).body.story;
    await send(anna, from, { storyId: story.id, text: 'nice' }).expect(201);
    await forward(anna, to, (await newest(anna, from)).id).expect(201);
    expect(await newest(vera, to)).toMatchObject({ kind: 'STORY', text: 'nice', story: { id: story.id }, isForwarded: true });
  });

  it('[033-AC8] a voice', async () => {
    const { from, to } = await twoTalks();
    const source = await file(bobur, from, (await uploadVoice(bobur, await sound('webm', 2)).expect(201)).body.media.id);
    await forward(anna, to, source.id).expect(201);
    const got = await newest(vera, to);
    expect(got.file).toMatchObject({ kind: 'AUDIO', durationSec: source.file.durationSec });
    await vera.get(got.file.url).expect(200);
  });

  it('[033-AC8] works in a group, and the same request sent twice writes one message', async () => {
    const from = await newTalk();
    const group = await newGroup(bobur, vera);
    const source = await file(bobur, from, await photo(bobur));
    const id = randomUUID();
    await forward(anna, group, source.id, id).expect(201);
    await forward(anna, group, source.id, id).expect(201);
    expect((await messages(vera, group)).items.filter((item: { kind: string }) => item.kind === 'FILE')).toHaveLength(1);
    expect(await db.media.count({ where: { messageId: { not: null } } })).toBe(2);
  });

  it('[033-AC9] a message that I do not see, a missing one and a line about the group are refused the same way', async () => {
    const { from, to } = await twoTalks();
    const foreign = await write(bobur, await newTalk(bobur, vera), 'not for Anna');
    const cleared = await write(bobur, from, 'deleted from my list');
    await anna.delete(`/api/conversations/${from}`).expect(204);
    const group = await newGroup(bobur, vera);
    const line = (await messages(anna, group)).items.at(-1);
    expect(line.kind).toBe('EVENT');
    for (const id of [foreign.id, cleared.id, line.id, randomUUID()]) {
      const { body } = await forward(anna, to, id).expect(400);
      expect(body.error).toEqual({ code: 'VALIDATION_ERROR', fields: { forwardId: 'INVALID' } });
    }
    expect((await messages(vera, to)).texts).toEqual(['second', 'first']);
  });

  it('[033-AC9] a post and a story that I do not see any more', async () => {
    const { from, to } = await twoTalks();
    await follow(anna, bobur);
    const post = (await bobur.post('/api/posts', { caption: 'my post', mediaIds: [await photo(bobur)] }).expect(201)).body.post;
    await send(bobur, from, { postId: post.id }).expect(201);
    const { id } = await newest(anna, from);
    await bobur.delete(`/api/posts/${post.id}`).expect(204);
    await forward(anna, to, id).expect(400);
  });

  it('[033-AC10] the copy lives when the first message is deleted', async () => {
    const { from, to } = await twoTalks();
    const source = await file(bobur, from, await photo(bobur));
    await forward(anna, to, source.id).expect(201);
    await bobur.delete(`/api/messages/${source.id}`).expect(204);
    await bobur.get(source.file.url).expect(404);
    await vera.get((await newest(vera, to)).file.url).expect(200);
  });

  it('[033-AC10] the usual rules of a request work', async () => {
    const from = await newTalk();
    const source = await write(bobur, from, 'the words');
    await setPrivate(vera);
    const request = await open(anna, vera);
    await forward(anna, request, source.id).expect(201);
    expect((await box(vera, 'requests')).ids).toEqual([request]);
    expect((await forward(anna, request, source.id).expect(403)).body.error.code).toBe('WAIT_FOR_ACCEPT');
    await vera.put(`/api/users/${anna.id}/block`).expect(204);
    await forward(anna, request, source.id).expect(404);
  });
});
