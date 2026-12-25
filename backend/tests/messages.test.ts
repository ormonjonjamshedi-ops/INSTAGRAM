// Conversations and messages: opening, writing, lists, reading, deleting and who may do it.
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { app, db, newUser, ORIGIN, PASSWORD, setAvatar, type TestUser } from './support/people.js';
import { box, counts, follow, messages, open, see, send, write } from './support/talk.js';

const MISSING = '00000000-0000-4000-8000-000000000000';

let anna: TestUser;
let boris: TestUser;
let talk: string;
beforeEach(async () => {
  await db.user.deleteMany();
  await db.conversation.deleteMany();
  [anna, boris] = [await newUser('anna'), await newUser('boris')];
  await follow(anna, boris);
  await follow(boris, anna); // they know each other: no requests here
  talk = await open(anna, boris);
});

describe('conversations', () => {
  it('[013-AC1] two people have one conversation, even when both open it at once', async () => {
    const vera = await newUser('vera');
    const ids = await Promise.all([open(anna, vera), open(vera, anna), open(anna, vera), open(vera, anna)]);
    expect(new Set(ids).size).toBe(1);
    expect(await open(boris, anna)).toBe(talk);
  });

  it('[013-AC2] nobody writes to himself or to a missing person', async () => {
    const { body } = await anna.post('/api/conversations', { userId: anna.id }).expect(400);
    expect(body.error.code).toBe('CANNOT_WRITE_SELF');
    await anna.post('/api/conversations', { userId: MISSING }).expect(404);
    await anna.post('/api/conversations', { userId: 'x' }).expect(400);
    await anna.post('/api/conversations', {}).expect(400);
  });

  it('[013-AC3] the list has the newest conversation first and no empty ones', async () => {
    const vera = await newUser('vera');
    await follow(anna, vera);
    const second = await open(vera, anna);
    expect((await box(anna)).items).toEqual([]);

    await write(anna, talk, 'one');
    await write(vera, second, 'two');
    const list = await box(anna);
    expect(list.ids).toEqual([second, talk]);
    expect(list.nextCursor).toBeNull();
    expect(list.items[0]).toMatchObject({
      person: { username: 'vera' }, isUnread: true, last: { text: 'two', isMine: false, createdAt: expect.any(String) },
    });
    expect(list.items[1]).toMatchObject({ person: { username: 'boris' }, isUnread: false, last: { text: 'one', isMine: true } });

    await write(boris, talk, 'three');
    expect((await box(anna)).ids).toEqual([talk, second]);
  });

  it('[013-AC3] the list comes in parts of ten', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 12; i += 1) {
      const { id } = await db.user.create({
        data: { fullName: 'P', username: `p${i}`, email: `p${i}@x.tj`, phone: `+7900000${100 + i}`, passwordHash: 'h' },
      });
      const { body } = await anna.post('/api/conversations', { userId: id }).expect(200);
      await write(anna, body.conversation.id);
      ids.unshift(body.conversation.id);
    }
    const first = await box(anna);
    expect(first.ids).toEqual(ids.slice(0, 10));
    const second = await box(anna, 'main', `&before=${first.nextCursor}`);
    expect(second.ids).toEqual(ids.slice(10));
    expect(second.nextCursor).toBeNull();
    await anna.get('/api/conversations?box=main&before=x').expect(400);
    await anna.get('/api/conversations?box=other').expect(400);
  });

  it('[013-AC4] a conversation shows 20 messages at a time, without repeats and gaps', async () => {
    const numbers = Array.from({ length: 45 }, (_, i) => `${i}`);
    for (const text of numbers) {
      await db.message.create({ data: { conversationId: talk, senderId: anna.id, kind: 'TEXT', text } });
    }
    const first = await messages(boris, talk);
    expect(first.texts).toHaveLength(20);
    await write(anna, talk, 'new'); // a message between two parts moves nothing
    const second = await messages(boris, talk, `?before=${first.nextCursor}`);
    const third = await messages(boris, talk, `?before=${second.nextCursor}`);
    expect([...first.texts, ...second.texts, ...third.texts]).toEqual(numbers.toReversed());
    expect(third.nextCursor).toBeNull();
  });

  it('[013-AC30] the other person is only a name, a username and a photo', async () => {
    await setAvatar(boris);
    await write(boris, talk);
    const keys = ['avatarUrl', 'fullName', 'id', 'username'];
    expect(Object.keys((await see(anna, talk)).person).sort()).toEqual(keys);
    expect(Object.keys((await box(anna)).items[0].person).sort()).toEqual(keys);
    const { text } = await anna.get(`/api/conversations/${talk}/messages`);
    for (const secret of [boris.email, boris.phone]) expect(text).not.toContain(secret);
  });
});

describe('writing', () => {
  it('[013-AC6] keeps the text without spaces at the ends, lines inside stay', async () => {
    const { body } = await send(anna, talk, { text: '  one\r\n\r\ntwo  ' }).expect(201);
    expect(body.message).toMatchObject({ kind: 'TEXT', text: 'one\n\ntwo', isMine: true, file: null, post: null });
    await write(anna, talk, 'x'.repeat(1000));
    expect((await messages(boris, talk)).items[1]).toMatchObject({ text: 'one\n\ntwo', isMine: false });
  });

  it('[013-AC7] refuses an empty, too long or strange message and keeps nothing', async () => {
    for (const body of [{}, { text: '' }, { text: ' \n ' }, { text: 'x'.repeat(1001) }, { text: 5 }, { text: 'a\0' }, { text: 'a', more: 1 }]) {
      await send(anna, talk, body).expect(400);
    }
    await send(anna, talk, { id: 'not-an-id', text: 'a' }).expect(400);
    expect(await db.message.count()).toBe(0);
  });

  it('[013-AC8] the same message sent twice is written once', async () => {
    const body = { id: randomUUID(), text: 'once' };
    const answers = await Promise.all([send(anna, talk, body), send(anna, talk, body), send(anna, talk, body)]);
    expect(answers.map((answer) => answer.status)).toEqual([201, 201, 201]);
    expect(new Set(answers.map((answer) => answer.body.message.number)).size).toBe(1);
    expect((await messages(boris, talk)).texts).toEqual(['once']);

    // The id of somebody else's message, or of my message in another conversation, is refused.
    await send(boris, talk, body).expect(400);
    const vera = await newUser('vera');
    await send(anna, await open(anna, vera), body).expect(400);
    expect(await db.message.count()).toBe(1);
  });
});

describe('reading', () => {
  const read = (user: TestUser, number: number) => user.put(`/api/conversations/${talk}/read`, { number }).expect(204);

  it('[013-AC5] counts the unread conversations, not the messages', async () => {
    expect(await counts(anna)).toEqual({ unread: 0, requests: 0 });
    await write(boris, talk, 'one');
    const last = await write(boris, talk, 'two');
    expect(await counts(anna)).toEqual({ unread: 1, requests: 0 });
    expect(await counts(boris)).toEqual({ unread: 0, requests: 0 }); // his own messages are not unread
    await read(anna, last.number);
    expect(await counts(anna)).toEqual({ unread: 0, requests: 0 });
    expect((await see(anna, talk)).isUnread).toBe(false);
  });

  it('[013-AC25] "seen" stands at the last message that was really read', async () => {
    const first = await write(anna, talk, 'one');
    const second = await write(anna, talk, 'two');
    expect((await see(anna, talk)).seenId).toBeNull();
    await read(boris, first.number);
    expect((await see(anna, talk)).seenId).toBe(first.id);
    expect((await see(boris, talk)).isUnread).toBe(true);
    await read(boris, 2_000_000_000); // a number from the future counts only as the last message
    expect((await see(anna, talk)).seenId).toBe(second.id);
    await read(boris, first.number); // reading never goes back
    expect((await see(anna, talk)).seenId).toBe(second.id);

    const third = await write(anna, talk, 'three');
    expect((await see(anna, talk)).seenId).toBe(second.id);
    await anna.put(`/api/conversations/${talk}/read`, { number: third.number }).expect(204); // my own reading changes nothing
    expect((await see(anna, talk)).seenId).toBe(second.id);
    await anna.put(`/api/conversations/${talk}/read`, { number: -1 }).expect(400);
  });
});

describe('deleting', () => {
  it('[013-AC26] my message goes away for both, the list shows the one before', async () => {
    await write(anna, talk, 'one');
    const { id } = await write(anna, talk, 'two');
    await anna.delete(`/api/messages/${id}`).expect(204);
    for (const user of [anna, boris]) {
      expect((await messages(user, talk)).texts).toEqual(['one']);
      expect((await box(user)).items[0].last.text).toBe('one');
    }
    await anna.delete(`/api/messages/${id}`).expect(404);
  });

  it('[013-AC27] nobody deletes the message of another person or edits any message', async () => {
    const { id } = await write(anna, talk, 'one');
    const vera = await newUser('vera');
    await boris.delete(`/api/messages/${id}`).expect(403);
    await vera.delete(`/api/messages/${id}`).expect(404);
    await anna.patch(`/api/messages/${id}`, { text: 'two' }).expect(404);
    await anna.put(`/api/messages/${id}`, { text: 'two' }).expect(404);
    expect((await messages(boris, talk)).texts).toEqual(['one']);
  });

  it('[013-AC28] the messages of a deleted account stay, writing there is closed', async () => {
    await write(boris, talk, 'one');
    await write(anna, talk, 'two');
    await boris.delete('/api/me', { password: PASSWORD }).expect(204);

    expect(await see(anna, talk)).toMatchObject({ person: null, writing: 'GONE' });
    expect((await box(anna)).items[0]).toMatchObject({ person: null, last: { text: 'two' } });
    const list = await messages(anna, talk);
    expect(list.items.map((item: { text: string; isMine: boolean }) => [item.text, item.isMine])).toEqual([['two', true], ['one', false]]);
    const { body } = await send(anna, talk, { text: 'three' }).expect(403);
    expect(body.error.code).toBe('PERSON_GONE');
  });

  it('[013-AC38] a conversation without people is removed', async () => {
    await write(boris, talk, 'one');
    await boris.delete('/api/me', { password: PASSWORD }).expect(204);
    await anna.delete('/api/me', { password: PASSWORD }).expect(204);
    expect(await db.conversation.count()).toBe(0);
    expect(await db.message.count()).toBe(0);
  });

  it('[013-AC38] two people who leave at once leave no conversation behind', async () => {
    await write(boris, talk, 'one');
    await Promise.all([anna, boris].map((user) => user.delete('/api/me', { password: PASSWORD }).expect(204)));
    expect(await db.conversation.count()).toBe(0);
  });
});

it('[013-AC29] a stranger, a missing conversation and a guest', async () => {
  const { id } = await write(anna, talk, 'secret');
  const vera = await newUser('vera');
  const calls = (user: TestUser, talkId: string) => [
    user.get(`/api/conversations/${talkId}`),
    user.get(`/api/conversations/${talkId}/messages`),
    send(user, talkId, { text: 'x' }),
    send(user, talkId, { id, text: 'x' }),
    user.put(`/api/conversations/${talkId}/read`, { number: 1 }),
    user.post(`/api/conversations/${talkId}/accept`),
    user.post(`/api/conversations/${talkId}/decline`),
  ];
  const strange = await Promise.all(calls(vera, talk));
  const missing = await Promise.all(calls(vera, MISSING));
  expect(strange.map((res) => [res.status, res.text])).toEqual(missing.map((res) => [res.status, res.text]));
  expect(new Set(strange.map((res) => res.status))).toEqual(new Set([404]));
  await vera.get('/api/conversations/%00').expect(404);
  await vera.delete('/api/messages/%00').expect(404);

  for (const path of ['conversations?box=main', 'conversations/counts', `conversations/${talk}`, `conversations/${talk}/messages`]) {
    await request(app).get(`/api/${path}`).expect(401);
  }
  await request(app).post('/api/conversations').set('Origin', ORIGIN).send({ userId: anna.id }).expect(401);
  await request(app).delete(`/api/messages/${id}`).set('Origin', ORIGIN).expect(401);
});
