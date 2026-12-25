// Reactions to messages: putting, changing, removing and who may do it.
import { beforeEach, describe, expect, it } from 'vitest';
import { db, newUser, type TestUser } from './support/people.js';
import { box, counts, follow, messages, open, setPrivate, write } from './support/talk.js';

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

const react = (user: TestUser, id: string, emoji: unknown = '❤️') => user.put(`/api/messages/${id}/reaction`, { emoji });
const unreact = (user: TestUser, id: string) => user.delete(`/api/messages/${id}/reaction`);
/** What this person sees under the newest message: "boris ❤️", with a star for his own. */
async function seen(user: TestUser) {
  const { items } = await messages(user, talk);
  return items[0].reactions.map((one: { user: { username: string }; isMine: boolean; emoji: string }) =>
    `${one.user.username} ${one.emoji}${one.isMine ? '*' : ''}`);
}

describe('putting and removing', () => {
  it('[029-AC7] both people see it, another emoji takes its place, removing takes it away', async () => {
    const { id } = await write(anna, talk);
    expect(await seen(anna)).toEqual([]);
    await react(boris, id).expect(204);
    await react(anna, id, '😂').expect(204);
    expect(await seen(anna)).toEqual(['boris ❤️', 'anna 😂*']);
    expect(await seen(boris)).toEqual(['boris ❤️*', 'anna 😂']);
    await react(boris, id, '👍').expect(204);
    expect(await seen(anna)).toEqual(['boris 👍', 'anna 😂*']);
    await unreact(boris, id).expect(204);
    await unreact(boris, id).expect(204); // the first answer could be lost
    expect(await seen(boris)).toEqual(['anna 😂']);
  });

  it('[029-AC7] many requests at once leave one reaction', async () => {
    const { id } = await write(anna, talk);
    const answers = await Promise.all(['❤️', '😂', '😮', '😢'].map((emoji) => react(boris, id, emoji)));
    expect(answers.map(({ status }) => status)).toEqual([204, 204, 204, 204]);
    expect(await seen(anna)).toHaveLength(1);
  });

  it('[029-AC7] the answer has only the public data of the person', async () => {
    const { id } = await write(anna, talk);
    await react(boris, id).expect(204);
    const { items } = await messages(anna, talk);
    expect(items[0].reactions).toEqual([{ emoji: '❤️', isMine: false, user: { id: boris.id, username: 'boris', fullName: expect.any(String), avatarUrl: null } }]);
  });

  it('[029-AC12] a reaction moves no conversation and makes nothing unread', async () => {
    const vera = await newUser('vera');
    await follow(vera, anna);
    await follow(anna, vera);
    const { id } = await write(anna, talk);
    const second = await open(anna, vera);
    await write(anna, second);
    await react(boris, id).expect(204);
    expect((await box(anna)).ids).toEqual([second, talk]);
    expect(await counts(anna)).toEqual({ unread: 0, requests: 0 });
  });

  it('[029-AC12] goes away with the message and with the account', async () => {
    const [first, second] = [await write(anna, talk, 'one'), await write(anna, talk, 'two')];
    await react(boris, first.id).expect(204);
    await react(boris, second.id).expect(204);
    await anna.delete(`/api/messages/${first.id}`).expect(204);
    expect(await db.messageReaction.count()).toBe(1);
    await db.user.delete({ where: { id: boris.id } });
    expect(await seen(anna)).toEqual([]);
  });
});

describe('rights', () => {
  it('[029-AC11] a stranger, a missing message and a guest', async () => {
    const vera = await newUser('vera');
    const { id } = await write(anna, talk);
    await react(boris, id).expect(204);
    await react(vera, id).expect(404);
    await unreact(vera, id).expect(404);
    await react(anna, '00000000-0000-4000-8000-000000000000').expect(404);
    await react(anna, '%00').expect(404);
    await react(anna, id).set('Cookie', '').expect(401);
    expect(await seen(anna)).toEqual(['boris ❤️']);
  });

  it('[029-AC11] a block closes it in both directions', async () => {
    const { id } = await write(anna, talk);
    await react(boris, id).expect(204);
    await anna.put(`/api/users/${boris.id}/block`).expect(204);
    await react(boris, id, '😡').expect(404);
    await unreact(boris, id).expect(404);
    await react(anna, id).expect(404);
  });

  it('[029-AC11] only one emoji is taken', async () => {
    const { id } = await write(anna, talk);
    for (const bad of ['', 'a', '1', 'love', '❤️❤️', '❤️ ', '<b>', '\0', null, 5, undefined]) await react(boris, id, bad === undefined ? {} : bad).expect(400);
    for (const good of ['👨‍👩‍👧', '👍🏽', '🇹🇯']) await react(boris, id, good).expect(204);
    expect(await seen(anna)).toEqual(['boris 🇹🇯']);
  });

  it('[029-AC11] a request must be accepted first', async () => {
    const vera = await newUser('vera');
    await setPrivate(vera);
    const request = await open(anna, vera);
    const { id } = await write(anna, request);
    const refused = await react(vera, id).expect(403);
    expect(refused.body.error.code).toBe('NOT_ACCEPTED');
    await vera.post(`/api/conversations/${request}/accept`).expect(204);
    await react(vera, id).expect(204);
  });

  it('[029-AC11] the sender cannot see from a reaction that he was declined', async () => {
    const vera = await newUser('vera');
    const request = await open(anna, vera);
    const { id } = await write(anna, request);
    const before = await react(anna, id).expect(204);
    await vera.post(`/api/conversations/${request}/decline`).expect(204);
    const after = await react(anna, id, '😂').expect(204);
    expect(after.body).toEqual(before.body);
    await react(vera, id).expect(404); // she does not see these messages any more
  });
});
