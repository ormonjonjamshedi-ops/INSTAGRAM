// Muting, deleting a conversation from my list and forwarding.
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, newUser, png, upload, type TestUser } from './support/people.js';
import { box, counts, follow, messages, open, see, send, write } from './support/talk.js';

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
