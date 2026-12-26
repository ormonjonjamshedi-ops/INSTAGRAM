// A photo or a video that every person can open only once.
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { removeSeenFiles } from '../src/modules/conversations/once.service.js';
import { db, mp4, newUser, png, upload, uploadVideo, type TestUser } from './support/people.js';
import { box, follow, messages, open, see, send, write } from './support/talk.js';
import { sound, uploadVoice } from './support/voice.js';

let anna: TestUser;
let bobur: TestUser;
let vera: TestUser;
beforeEach(async () => {
  await db.conversation.deleteMany();
  await db.user.deleteMany();
  [anna, bobur, vera] = [await newUser('anna'), await newUser('bobur'), await newUser('vera')];
});

const MINUTE = 60_000;
const later = (minutes: number) => new Date(Date.now() + minutes * MINUTE);

async function newTalk() {
  await follow(bobur, anna);
  const talk = await open(anna, bobur);
  await write(anna, talk, 'hi');
  return talk;
}
async function newGroup(...people: TestUser[]) {
  const { body } = await anna.post('/api/conversations/groups', { id: randomUUID(), name: 'Three', userIds: people.map(({ id }) => id) }).expect(201);
  return body.conversation.id as string;
}
/** Anna sends a photo that is opened once. */
async function sendOnce(talk: string, user = anna) {
  const mediaId = (await upload(user, png()).expect(201)).body.media.id as string;
  const { body } = await send(user, talk, { mediaId, isOnce: true }).expect(201);
  return { mediaId, id: body.message.id as string, message: body.message };
}
const look = (user: TestUser, id: string, openId: string = randomUUID()) => user.post(`/api/messages/${id}/open`, { openId });
const newest = async (user: TestUser, talk: string) => (await messages(user, talk)).items[0];
const hasFile = async (mediaId: string) => (await db.media.count({ where: { id: mediaId } })) === 1;
const block = (user: TestUser, other: TestUser) => user.put(`/api/users/${other.id}/block`).expect(204);

describe('a file to see once', () => {
  it('[033-AC12] nobody gets its address before it is opened, and the direct address is closed', async () => {
    const talk = await newTalk();
    const { mediaId, message } = await sendOnce(talk);
    const forSender = { kind: 'FILE', file: null, once: { kind: 'IMAGE', isOpened: false, viewCount: 0 } };
    expect(message).toMatchObject(forSender);
    for (const user of [anna, bobur]) {
      expect(await newest(user, talk)).toMatchObject(forSender);
      expect(JSON.stringify([await messages(user, talk), await see(user, talk), await box(user)])).not.toContain(mediaId);
      await user.get(`/api/media/${mediaId}`).expect(404);
    }
    const usual = (await upload(anna, png())).body.media.id;
    await send(anna, talk, { mediaId: usual, isOnce: false }).expect(201);
    expect(await newest(bobur, talk)).toMatchObject({ file: { id: usual }, once: null });
  });

  it('[033-AC13] [033-AC15] the first opening gives the file, then nobody can open it', async () => {
    const talk = await newTalk();
    const { id } = await sendOnce(talk);
    const openId = randomUUID();
    const res = await look(bobur, id, openId).expect(200);
    expect(Buffer.compare(res.body, png())).toBe(0);
    expect(res.headers).toMatchObject({ 'content-type': 'image/png', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });

    expect((await look(bobur, id).expect(410)).body.error.code).toBe('ONCE_USED'); // another device or a new page
    expect((await newest(bobur, talk)).once).toEqual({ kind: 'IMAGE', isOpened: true, viewCount: 0 });
    expect((await newest(anna, talk)).once).toEqual({ kind: 'IMAGE', isOpened: false, viewCount: 1 });
    await look(anna, id).expect(403);
  });

  it('[033-AC13] [033-AC16] the same opening may ask again for 2 minutes: the answer could be lost', async () => {
    const talk = await newTalk();
    const { id } = await sendOnce(talk);
    const openId = randomUUID();
    await look(bobur, id, openId).expect(200);
    await look(bobur, id, openId).expect(200);
    await db.onceView.updateMany({ data: { openedAt: later(-2.1) } });
    await look(bobur, id, openId).expect(410);
  });

  it('[033-AC13] two devices at the same moment: only one gets the file', async () => {
    const { id } = await sendOnce(await newTalk());
    const answers = await Promise.all(Array.from({ length: 6 }, () => look(bobur, id)));
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 410, 410, 410, 410, 410]);
  });

  it('[033-AC13] a video too, a voice cannot be sent like this', async () => {
    const talk = await newTalk();
    const video = (await uploadVideo(anna)).body.media.id;
    const { body } = await send(anna, talk, { mediaId: video, isOnce: true }).expect(201);
    expect(body.message.once.kind).toBe('VIDEO');
    const res = await look(bobur, body.message.id).buffer(true).parse((stream, done) => {
      const parts: Buffer[] = [];
      stream.on('data', (part: Buffer) => parts.push(part)).on('end', () => done(null, Buffer.concat(parts)));
    }).expect(200);
    expect(Buffer.compare(res.body, mp4())).toBe(0);

    const { media } = (await uploadVoice(anna, await sound('webm', 2))).body;
    await send(anna, talk, { mediaId: media.id, isOnce: true }).expect(400);
  });

  it('[033-AC13] a stranger, a usual message and a wrong body', async () => {
    const talk = await newTalk();
    const { id } = await sendOnce(talk);
    await look(vera, id).expect(404);
    await look(bobur, randomUUID()).expect(404);
    await look(bobur, (await write(anna, talk, 'text')).id).expect(404);
    await bobur.post(`/api/messages/${id}/open`, {}).expect(400);
    await block(bobur, anna);
    await look(bobur, id).expect(404);
    expect(await db.onceView.count()).toBe(0);
  });

  it('[033-AC9] cannot be forwarded', async () => {
    const talk = await newTalk();
    const { id } = await sendOnce(talk);
    for (const user of [anna, bobur]) await send(user, talk, { forwardId: id }).expect(400);
  });

  it('[033-AC15] while it is a request, the sender does not learn that it was opened', async () => {
    const talk = await open(anna, bobur);
    const { id } = await sendOnce(talk);
    await look(bobur, id).expect(200);
    expect((await newest(anna, talk)).once.viewCount).toBe(0);
    await bobur.post(`/api/conversations/${talk}/accept`).expect(204);
    expect((await newest(anna, talk)).once.viewCount).toBe(1);
  });
});

describe('removing the file', () => {
  it('[033-AC14] it goes 2 minutes after the only reader has opened it, the message stays', async () => {
    const talk = await newTalk();
    const { id, mediaId } = await sendOnce(talk);
    const usual = (await upload(anna, png())).body.media.id;
    await send(anna, talk, { mediaId: usual }).expect(201);
    expect(await removeSeenFiles(db, later(60))).toBe(0); // not opened yet
    await look(bobur, id).expect(200);
    expect(await removeSeenFiles(db, later(1))).toBe(0); // he can still be asking again
    expect(await removeSeenFiles(db, later(3))).toBe(1);
    expect([await hasFile(mediaId), await hasFile(usual)]).toEqual([false, true]);
    expect(await db.mediaBlob.count({ where: { mediaId } })).toBe(0);
    expect((await messages(anna, talk)).items[1]).toMatchObject({ id, once: { kind: 'IMAGE', viewCount: 1 } });
    await look(bobur, id).expect(410);
  });

  it('[033-AC14] [033-AC15] in a group everybody is awaited, only not those who have left', async () => {
    const zara = await newUser('zara');
    const group = await newGroup(bobur, vera, zara);
    const { id, mediaId } = await sendOnce(group);
    await look(bobur, id).expect(200);
    await look(vera, id).expect(200);
    expect((await newest(anna, group)).once.viewCount).toBe(2);
    expect(await removeSeenFiles(db, later(3))).toBe(0);
    await zara.delete(`/api/conversations/${group}/members/${zara.id}`).expect(204);
    expect(await removeSeenFiles(db, later(3))).toBe(1);
    expect(await hasFile(mediaId)).toBe(false);
  });

  it('[033-AC14] a person who came later is not awaited, one with a block is not awaited too', async () => {
    const zara = await newUser('zara');
    const group = await newGroup(bobur, vera);
    const { id } = await sendOnce(group);
    await anna.post(`/api/conversations/${group}/members`, { userIds: [zara.id] });
    await block(vera, anna);
    await look(zara, id).expect(404);
    await look(vera, id).expect(404);
    await look(bobur, id).expect(200);
    expect(await removeSeenFiles(db, later(3))).toBe(1);
    // After the block ends she sees the message, but there is nothing to open.
    await vera.delete(`/api/users/${anna.id}/block`).expect(204);
    expect((await messages(vera, group)).items.find((item: { id: string }) => item.id === id).once.isOpened).toBe(true);
    await look(vera, id).expect(410);
  });

  it('[033-AC14] nobody is left who could open it', async () => {
    const talk = await newTalk();
    await sendOnce(talk);
    await bobur.delete(`/api/conversations/${talk}`).expect(204);
    expect(await removeSeenFiles(db)).toBe(1);
  });
});
