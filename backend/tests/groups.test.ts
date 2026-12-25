// Groups: making one, who may do what, blocks and the messages inside.
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { removeForgottenFiles } from '../src/modules/media/media.cleaner.js';
import { db, newUser, PASSWORD, png, upload, uploadVideo, type TestUser } from './support/people.js';
import { box, counts, messages, open, see, send, write } from './support/talk.js';

let anna: TestUser;
let bobur: TestUser;
let vera: TestUser;
let dima: TestUser;
beforeEach(async () => {
  await db.conversation.deleteMany();
  await db.user.deleteMany();
  [anna, bobur, vera, dima] = [await newUser('anna'), await newUser('bobur'), await newUser('vera'), await newUser('dima')];
});

const photo = async (user: TestUser) => (await upload(user, png()).expect(201)).body.media.id as string;
const block = (user: TestUser, other: TestUser) => user.put(`/api/users/${other.id}/block`);
const add = (user: TestUser, group: string, ...people: { id: string }[]) =>
  user.post(`/api/conversations/${group}/members`, { userIds: people.map((person) => person.id) });
const remove = (user: TestUser, group: string, other: TestUser) => user.delete(`/api/conversations/${group}/members/${other.id}`);
const edit = (user: TestUser, group: string, body: object) => user.patch(`/api/conversations/${group}/group`, body);
const names = async (user: TestUser, group: string) => {
  const { body } = await user.get(`/api/conversations/${group}/members`).expect(200);
  return body.items.map((person: { username: string; isAdmin: boolean }) => person.username + (person.isAdmin ? '*' : '')) as string[];
};
const make = (user: TestUser, people: { id: string }[], more: object = {}) =>
  user.post('/api/conversations/groups', { id: randomUUID(), name: 'Дӯстон', userIds: people.map((person) => person.id), ...more });
/** Anna makes a group with Bobur and Vera. */
async function newGroup(more: object = {}) {
  const { body } = await make(anna, [bobur, vera], more).expect(201);
  return body.conversation.id as string;
}
/** The lines about the group, old first. */
async function events(user: TestUser, group: string) {
  const { items } = await messages(user, group);
  return items.filter((item: { kind: string }) => item.kind === 'EVENT').reverse()
    .map((item: { event: string; sender: { username: string } | null; target: { username: string } | null; text: string | null }) =>
      [item.event, item.sender?.username, item.target?.username, item.text].filter(Boolean).join(' '));
}
/** People made directly in the database: 30 registrations are slow. */
async function crowd(size: number) {
  const people = Array.from({ length: size }, (_, i) => ({
    id: randomUUID(), username: `crowd${i}`, fullName: `Crowd ${i}`, email: `crowd${i}@example.com`, phone: `+99291${1000000 + i}`, passwordHash: 'x',
  }));
  await db.user.createMany({ data: people });
  return people;
}

describe('making', () => {
  it('[031-AC1] all members see the new group in the usual list', async () => {
    const mediaId = await photo(anna);
    const group = await newGroup({ mediaId });
    expect(await see(anna, group)).toMatchObject({
      person: null, isRequest: false, writing: 'OPEN', seenId: null,
      group: { name: 'Дӯстон', photoUrl: `/api/media/${mediaId}`, memberCount: 3, isAdmin: true },
    });
    for (const user of [bobur, vera]) {
      const list = await box(user);
      expect(list.ids).toEqual([group]);
      expect(list.items[0]).toMatchObject({ isUnread: true, group: { name: 'Дӯстон', isAdmin: false }, last: { event: 'CREATED' } });
      expect(await counts(user)).toEqual({ unread: 1, requests: 0 });
      await user.get(`/api/media/${mediaId}`).expect(200);
    }
    await dima.get(`/api/media/${mediaId}`).expect(404);
    expect(await names(vera, group)).toEqual(['anna*', 'bobur', 'vera']);
  });

  it('[031-AC1] two people keep their own talk and may have many groups', async () => {
    const talk = await open(anna, bobur);
    await write(anna, talk);
    const [first, second] = [await newGroup(), await newGroup()];
    expect((await box(anna)).ids).toEqual([second, first, talk]);
    expect(await open(bobur, anna)).toBe(talk);
    expect(await see(anna, talk)).toMatchObject({ group: null, person: { username: 'bobur' } });
  });

  it.each([
    ['an empty name', { name: '  ' }, { name: 'REQUIRED' }],
    ['a long name', { name: 'я'.repeat(51) }, { name: 'TOO_LONG' }],
    ['a wrong key', { isGroup: true }, { isGroup: 'INVALID' }],
  ])('[031-AC2] refuses %s', async (_what, more, fields) => {
    const { body } = await make(anna, [bobur, vera], more).expect(400);
    expect(body.error).toEqual({ code: 'VALIDATION_ERROR', fields });
    expect(await db.conversation.count()).toBe(0);
  });

  it('[031-AC2] needs two other people, and I myself do not count', async () => {
    const { body } = await make(anna, [bobur, bobur, anna]).expect(400);
    expect(body.error.fields).toEqual({ userIds: 'TOO_SHORT' });
    await make(anna, [bobur, vera], { name: 'я'.repeat(50) }).expect(201);
  });

  it('[031-AC2] takes 32 people and not one more', async () => {
    const people = await crowd(32);
    expect((await make(anna, people).expect(409)).body.error.code).toBe('GROUP_FULL');
    const group = (await make(anna, people.slice(0, 30)).expect(201)).body.conversation.id; // 31 with Anna

    const answers = await Promise.all([add(anna, group, bobur), add(anna, group, vera)]); // only one place
    expect(answers.map((res) => res.status).sort()).toEqual([204, 409]);
    expect(await db.conversationMember.count({ where: { conversationId: group } })).toBe(32);
    await add(anna, group, people[0]!).expect(204); // he is already here
  });

  it('[031-AC15] the same request sent twice makes one group', async () => {
    const id = randomUUID();
    const answers = await Promise.all([make(anna, [bobur, vera], { id }), make(anna, [bobur, vera], { id })]);
    expect(answers.map((res) => res.status)).toEqual([201, 201]);
    await make(anna, [bobur, vera], { id }).expect(201);
    expect(await db.conversation.count()).toBe(1);
    expect(await events(anna, id)).toEqual(['CREATED anna Дӯстон']);
    await make(dima, [bobur, vera], { id }).expect(400); // somebody else's id
  });

  it('[031-AC1] takes only my own free photo', async () => {
    const [alien, used] = [await photo(bobur), await photo(anna)];
    await anna.put('/api/me/avatar', { mediaId: used }).expect(200);
    const video = (await uploadVideo(anna)).body.media.id;
    for (const mediaId of [alien, used, video, randomUUID()]) {
      expect((await make(anna, [bobur, vera], { mediaId }).expect(400)).body.error.fields).toEqual({ mediaId: 'INVALID' });
    }
  });

  it('[031-AC1] the photo of a group is not free any more', async () => {
    const mediaId = await photo(anna);
    const group = await newGroup({ mediaId });
    await anna.put('/api/me/avatar', { mediaId }).expect(404);
    await send(anna, group, { mediaId }).expect(400);
    await anna.post('/api/posts', { caption: '', mediaIds: [mediaId] }).expect(400);
    expect(await removeForgottenFiles(db, new Date(Date.now() + 48 * 60 * 60 * 1000))).toBe(0);
  });
});

describe('coming', () => {
  it('[031-AC3] a stranger comes at once, without a request', async () => {
    const group = await newGroup();
    await add(bobur, group, dima).expect(204); // a usual member adds
    expect((await box(dima, 'requests')).ids).toEqual([]);
    expect((await box(dima)).ids).toEqual([group]);
    await write(dima, group, 'салом');
    expect((await messages(anna, group)).texts[0]).toBe('салом');
  });

  it('[031-AC3] a block in either direction looks like a missing person', async () => {
    const group = await newGroup();
    await block(dima, bobur).expect(204);
    const refused = await add(bobur, group, dima).expect(404);
    expect(refused.body).toEqual((await add(bobur, group, { id: randomUUID() }).expect(404)).body);
    await add(dima, group, bobur).expect(404);
    await make(bobur, [vera, dima]).expect(404);
    await add(anna, group, dima).expect(204); // Anna has no block with him
  });

  it('[031-AC4] a new member sees only what comes after him', async () => {
    const group = await newGroup();
    await write(anna, group, 'old');
    const mediaId = await photo(anna);
    const old = (await send(anna, group, { mediaId }).expect(201)).body.message;
    await add(anna, group, dima).expect(204);
    await write(anna, group, 'new');

    expect((await messages(dima, group)).texts).toEqual(['new', null]);
    expect(await events(dima, group)).toEqual(['ADDED anna dima']);
    await dima.get(`/api/media/${mediaId}`).expect(404);
    await dima.put(`/api/messages/${old.id}/reaction`, { emoji: '👍' }).expect(404);
    await bobur.get(`/api/media/${mediaId}`).expect(200);
  });

  it('[031-AC4] who comes back does not see what was written before', async () => {
    const group = await newGroup();
    await write(anna, group, 'first');
    await remove(bobur, group, bobur).expect(204);
    await write(anna, group, 'without you');
    await add(anna, group, bobur).expect(204);
    expect((await messages(bobur, group)).texts).toEqual([null]);
  });
});

describe('rights', () => {
  it('[031-AC5] every member changes the name and the photo', async () => {
    const [first, second] = [await photo(anna), await photo(bobur)];
    const group = await newGroup({ mediaId: first });
    const { body } = await edit(bobur, group, { name: ' Синфи  \n 11 ', mediaId: second }).expect(200);
    expect(body.conversation.group).toMatchObject({ name: 'Синфи 11', photoUrl: `/api/media/${second}` });
    expect(await db.media.count({ where: { id: first } })).toBe(0); // the old file is not needed
    await edit(vera, group, { mediaId: null }).expect(200);
    expect((await see(anna, group)).group.photoUrl).toBeNull();
    await edit(vera, group, { name: '' }).expect(400);
  });

  it('[031-AC6] only the admin removes a person, and the group is gone for him', async () => {
    const group = await newGroup();
    const mediaId = await photo(anna);
    const { id } = (await send(anna, group, { mediaId }).expect(201)).body.message;
    expect((await remove(bobur, group, vera).expect(403)).body.error.code).toBe('FORBIDDEN');
    await remove(anna, group, vera).expect(204);

    expect((await box(vera)).ids).toEqual([]);
    expect(await counts(vera)).toEqual({ unread: 0, requests: 0 });
    await vera.get(`/api/conversations/${group}/messages`).expect(404);
    await vera.get(`/api/media/${mediaId}`).expect(404);
    await vera.put(`/api/messages/${id}/reaction`, { emoji: '👍' }).expect(404);
    await send(vera, group, { text: 'hi' }).expect(404);
    await remove(anna, group, vera).expect(404); // he is not here any more
  });

  it('[031-AC7] who leaves does not see the group, and his messages stay', async () => {
    const group = await newGroup();
    await write(bobur, group, 'bye');
    await remove(bobur, group, bobur).expect(204);
    expect((await box(bobur)).ids).toEqual([]);
    await bobur.get(`/api/conversations/${group}`).expect(404);
    const { items } = await messages(anna, group);
    expect(items[1]).toMatchObject({ text: 'bye', sender: { username: 'bobur' } });
  });

  it('[031-AC8] when the admin leaves, the oldest member is the admin', async () => {
    const group = await newGroup();
    await add(anna, group, dima).expect(204);
    await remove(anna, group, anna).expect(204);
    expect(await names(vera, group)).toEqual(['bobur*', 'vera', 'dima']);
    await add(bobur, group, anna).expect(204); // the first admin comes back as the last one
    expect(await names(vera, group)).toEqual(['bobur*', 'vera', 'dima', 'anna']);
    expect((await see(bobur, group)).group.isAdmin).toBe(true);
    await remove(bobur, group, vera).expect(204);
  });

  it('[031-AC8] the same after the admin deletes the account; the messages and the photo stay', async () => {
    const mediaId = await photo(anna);
    const group = await newGroup({ mediaId });
    await write(anna, group, 'still here');
    await anna.delete('/api/me', { password: PASSWORD }).expect(204);
    expect(await names(vera, group)).toEqual(['bobur*', 'vera']);
    expect((await messages(vera, group)).items[0]).toMatchObject({ text: 'still here', sender: null, isMine: false });
    await vera.get(`/api/media/${mediaId}`).expect(200);
  });

  it('[031-AC8] the last person takes the group with him', async () => {
    const group = await newGroup();
    for (const user of [anna, bobur, vera]) await remove(user, group, user).expect(204);
    expect(await db.conversation.count()).toBe(0);
    expect(await db.message.count()).toBe(0);
  });

  it('[031-AC9] a stranger gets the answer of a missing group', async () => {
    const [group, talk] = [await newGroup(), await open(anna, bobur)];
    const message = await write(anna, group);
    const calls = (id: string, user: TestUser) => [
      user.get(`/api/conversations/${id}`), user.get(`/api/conversations/${id}/messages`), send(user, id, { text: 'hi' }),
      user.put(`/api/conversations/${id}/read`, { number: 1 }), user.post(`/api/conversations/${id}/accept`),
      user.get(`/api/conversations/${id}/members`), add(user, id, vera), remove(user, id, bobur), remove(user, id, user), edit(user, id, { name: 'x' }),
    ];
    for (const [i, call] of calls(group, dima).entries()) {
      const answer = await call;
      expect([i, answer.status, answer.body]).toEqual([i, 404, (await calls(randomUUID(), dima)[i]!).body]);
    }
    await dima.delete(`/api/messages/${message.id}`).expect(404);
    // A talk of two people is not a group.
    for (const call of calls(talk, anna).slice(5)) expect((await call).status).toBe(404);
  });

  it('[031-AC9] the list of members has no private fields', async () => {
    const group = await newGroup();
    const { body } = await vera.get(`/api/conversations/${group}/members`).expect(200);
    expect(Object.keys(body.items[0]).sort()).toEqual(['avatarUrl', 'fullName', 'id', 'isAdmin', 'username']);
  });
});

describe('a block inside a group', () => {
  it('[031-AC10] the two people stay and do not see each other, the others see everything', async () => {
    const group = await newGroup();
    await write(anna, group, 'one');
    await block(vera, bobur).expect(204);
    const mediaId = await photo(bobur);
    await send(bobur, group, { mediaId }).expect(201);
    const last = await write(bobur, group, 'from bobur');

    for (const user of [anna, bobur, vera]) expect((await box(user)).ids).toEqual([group]);
    expect((await messages(anna, group)).texts.slice(0, 3)).toEqual(['from bobur', null, 'one']);
    expect((await messages(vera, group)).texts).toEqual(['one', 'Дӯстон']);
    expect((await see(vera, group)).last.text).toBe('one');
    expect(await names(vera, group)).toEqual(['anna*', 'vera']);
    expect((await see(vera, group)).group.memberCount).toBe(2);
    await vera.get(`/api/media/${mediaId}`).expect(404);
    await vera.put(`/api/messages/${last.id}/reaction`, { emoji: '👍' }).expect(404);

    await write(vera, group, 'from vera');
    expect((await messages(bobur, group)).texts[0]).toBe('from bobur'); // it works in both directions

    await vera.delete(`/api/users/${bobur.id}/block`).expect(204);
    expect((await messages(vera, group)).texts.slice(0, 3)).toEqual(['from vera', 'from bobur', null]);
  });

  it('[031-AC10] a hidden message is not unread', async () => {
    const group = await newGroup();
    const { number } = await write(anna, group);
    await vera.put(`/api/conversations/${group}/read`, { number }).expect(204);
    await block(bobur, vera).expect(204);
    await write(bobur, group);
    expect(await counts(vera)).toEqual({ unread: 0, requests: 0 });
    expect(await counts(anna)).toEqual({ unread: 1, requests: 0 });
  });

  it('[031-AC10] hides reactions and the lines about the person', async () => {
    const group = await newGroup();
    const { id } = await write(anna, group);
    await bobur.put(`/api/messages/${id}/reaction`, { emoji: '👍' }).expect(204);
    await block(vera, bobur).expect(204);
    await block(vera, dima).expect(204);
    await add(anna, group, dima).expect(204);
    expect((await messages(vera, group)).items.map((item: { reactions: object[] }) => item.reactions.length)).toEqual([0, 0]);
    expect(await events(vera, group)).toEqual(['CREATED anna Дӯстон']);
    expect((await messages(anna, group)).items[1].reactions).toHaveLength(1);
    expect(await events(anna, group)).toEqual(['CREATED anna Дӯстон', 'ADDED anna dima']);
  });
});

describe('messages', () => {
  it('[031-AC11] a text, a file, a reaction and a deletion reach everybody', async () => {
    const group = await newGroup();
    const { id } = await write(bobur, group, 'салом');
    expect((await messages(anna, group)).items[0]).toMatchObject({ text: 'салом', isMine: false, sender: { username: 'bobur' } });
    const mediaId = await photo(bobur);
    await send(bobur, group, { mediaId }).expect(201);
    await vera.get(`/api/media/${mediaId}`).expect(200);
    await vera.put(`/api/messages/${id}/reaction`, { emoji: '❤️' }).expect(204);
    expect((await messages(anna, group)).items[1].reactions).toMatchObject([{ emoji: '❤️', user: { username: 'vera' } }]);
    await anna.delete(`/api/messages/${id}`).expect(403); // the admin does not delete the messages of others
    await bobur.delete(`/api/messages/${id}`).expect(204);
    expect((await messages(vera, group)).texts).not.toContain('салом');
  });

  it('[031-AC12] every change of the group is a line in the chat', async () => {
    const group = await newGroup();
    await edit(bobur, group, { name: 'Нав' }).expect(200);
    await edit(bobur, group, { name: 'Нав' }).expect(200); // nothing has changed
    await edit(anna, group, { mediaId: await photo(anna) }).expect(200);
    await add(vera, group, dima).expect(204);
    await remove(anna, group, dima).expect(204);
    await remove(vera, group, vera).expect(204);
    expect(await events(anna, group)).toEqual([
      'CREATED anna Дӯстон', 'NAMED bobur Нав', 'PHOTO anna', 'ADDED vera dima', 'REMOVED anna dima', 'LEFT vera',
    ]);
  });

  it('[031-AC12] nobody deletes such a line or reacts to it', async () => {
    const group = await newGroup();
    const { id } = (await messages(anna, group)).items[0];
    await anna.delete(`/api/messages/${id}`).expect(403);
    await anna.put(`/api/messages/${id}/reaction`, { emoji: '👍' }).expect(403);
  });

  it('[031-AC13] reading clears the mark and is not shown to the others', async () => {
    const group = await newGroup();
    const { number } = await write(anna, group);
    expect(await counts(bobur)).toEqual({ unread: 1, requests: 0 });
    await bobur.put(`/api/conversations/${group}/read`, { number }).expect(204);
    expect(await counts(bobur)).toEqual({ unread: 0, requests: 0 });
    expect((await see(anna, group)).seenId).toBeNull();
  });
});
