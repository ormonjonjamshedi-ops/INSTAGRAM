// A message from a stranger is a request: accepting, declining, limits, and what the sender learns.
import { beforeEach, describe, expect, it } from 'vitest';
import { db, newUser, type TestUser } from './support/people.js';
import { box, counts, follow, messages, open, see, send, setPrivate, write } from './support/talk.js';

let stranger: TestUser;
let owner: TestUser; // gets the request
let talk: string;
beforeEach(async () => {
  await db.user.deleteMany();
  await db.conversation.deleteMany();
  [stranger, owner] = [await newUser('stranger'), await newUser('owner')];
  talk = await open(stranger, owner);
});
const accept = (user = owner) => user.post(`/api/conversations/${talk}/accept`);
const decline = (user = owner) => user.post(`/api/conversations/${talk}/decline`);

/** In which box does the person see the conversation? */
async function placeOf(user: TestUser) {
  const [main, requests] = await Promise.all([box(user), box(user, 'requests')]);
  return [main.ids.includes(talk) && 'main', requests.ids.includes(talk) && 'requests'].filter(Boolean).join('+') || 'nowhere';
}

describe('a request', () => {
  it('[013-AC16] stands apart for the owner and in the main list for the sender', async () => {
    await write(stranger, talk);
    expect(await placeOf(owner)).toBe('requests');
    expect(await placeOf(stranger)).toBe('main');
    expect(await counts(owner)).toEqual({ unread: 0, requests: 1 });
    expect((await see(owner, talk)).isRequest).toBe(true);
    expect((await see(stranger, talk)).isRequest).toBe(false);
  });

  it('[013-AC16] is not needed when the owner follows the sender', async () => {
    await follow(owner, stranger);
    await write(stranger, talk);
    expect(await placeOf(owner)).toBe('main');
    // It does not matter that the sender follows the owner.
    const third = await newUser('third');
    await follow(third, owner);
    await write(third, await open(third, owner));
    expect((await box(owner, 'requests')).ids).toHaveLength(1);
  });

  it('[013-AC17] goes to the main list after accept, a reply or a follow', async () => {
    await write(stranger, talk);
    await accept().expect(204);
    await accept().expect(204); // the second press changes nothing
    expect(await placeOf(owner)).toBe('main');

    for (const [name, act] of [
      ['reply', (id: string) => write(owner, id)],
      ['follow', () => null],
    ] as const) {
      const other = await newUser(name);
      const id = await open(other, owner);
      await write(other, id);
      expect((await box(owner, 'requests')).ids).toEqual([id]);
      if (name === 'follow') await follow(owner, other);
      await act(id);
      expect((await box(owner)).ids).toContain(id);
      expect((await box(owner, 'requests')).ids).toEqual([]);
    }
  });

  it('[013-AC17] a follow request to a private sender is enough, unfollow does not bring the request back', async () => {
    await setPrivate(stranger);
    await write(stranger, talk);
    await follow(owner, stranger);
    expect(await placeOf(owner)).toBe('main');
    await owner.delete(`/api/users/${stranger.id}/follow`).expect(204);
    await write(stranger, talk);
    expect(await placeOf(owner)).toBe('main');
  });

  it('[013-AC17] a follow at the same moment as the first message leaves no request', async () => {
    for (let i = 0; i < 5; i += 1) {
      const other = await newUser(`other${i}`);
      const id = await open(other, owner);
      await Promise.all([write(other, id), follow(owner, other)]);
      expect((await box(owner)).ids).toContain(id);
    }
  });

  it('[013-AC18] an open account gets many messages before it answers', async () => {
    for (const text of ['one', 'two', 'three']) await write(stranger, talk, text);
    expect((await messages(owner, talk)).texts).toEqual(['three', 'two', 'one']);
    expect((await see(stranger, talk)).writing).toBe('OPEN');
  });

  it('[013-AC19] a private account gets one message until it accepts', async () => {
    await setPrivate(owner);
    expect((await see(stranger, talk)).writing).toBe('OPEN');
    const first = await write(stranger, talk);
    expect((await see(stranger, talk)).writing).toBe('WAIT');
    const { body } = await send(stranger, talk, { text: 'two' }).expect(403);
    expect(body.error.code).toBe('WAIT_FOR_ACCEPT');
    await stranger.delete(`/api/messages/${first.id}`).expect(204);
    await send(stranger, talk, { text: 'two' }).expect(403); // a deleted message counts too

    await write(owner, talk, 'answer');
    await write(stranger, talk, 'two');
    expect((await see(stranger, talk)).writing).toBe('OPEN');
  });

  it('[013-AC19] two messages at the same moment: only one is accepted, sending it again is fine', async () => {
    await setPrivate(owner);
    const answers = await Promise.all(['a', 'b', 'c'].map((text) => send(stranger, talk, { text })));
    expect(answers.map((res) => res.status).sort()).toEqual([201, 403, 403]);
    const { id, text } = answers.find((res) => res.status === 201)!.body.message;
    await send(stranger, talk, { id, text }).expect(201);
    expect(await db.message.count()).toBe(1);
  });

  it('[013-AC19] messages sent while the account was open count after it is closed', async () => {
    await write(stranger, talk);
    await setPrivate(owner);
    await send(stranger, talk, { text: 'two' }).expect(403);
    await setPrivate(owner, false);
    await write(stranger, talk, 'two');
  });

  it('[013-AC25] the sender does not see "seen" until the request is accepted', async () => {
    const { id, number } = await write(stranger, talk);
    await owner.put(`/api/conversations/${talk}/read`, { number }).expect(204);
    expect((await see(stranger, talk)).seenId).toBeNull();
    expect((await see(owner, talk)).isUnread).toBe(false);
    await accept().expect(204);
    expect((await see(stranger, talk)).seenId).toBe(id);
  });
});

describe('a declined request', () => {
  it('[013-AC20] the sender does not learn that the owner read the request and then declined it', async () => {
    const { number } = await write(stranger, talk);
    await owner.put(`/api/conversations/${talk}/read`, { number }).expect(204);
    await decline().expect(204);
    expect((await see(stranger, talk)).seenId).toBeNull();
  });

  it('[013-AC25] a message that was hidden from the owner is never "seen"', async () => {
    await write(stranger, talk, 'old');
    await decline().expect(204);
    await write(stranger, talk, 'hidden');
    await follow(owner, stranger);
    const { id, number } = await write(stranger, talk, 'new');
    await owner.put(`/api/conversations/${talk}/read`, { number }).expect(204);
    await stranger.delete(`/api/messages/${id}`).expect(204);
    expect((await see(stranger, talk)).seenId).toBeNull();
  });

  /** Everything the sender can learn about the conversation, without ids and times. */
  async function sideOfSender(user: TestUser, id: string) {
    const answer = await send(user, id, { text: 'again' });
    const parts = [answer.body, await see(user, id), await messages(user, id), await box(user), await counts(user)];
    return JSON.stringify([answer.status, parts], (key, value) =>
      (['id', 'number', 'createdAt', 'person', 'sender', 'seenId', 'ids', 'nextCursor'].includes(key) ? value === null : value));
  }

  it.each([true, false])('[013-AC20] the owner gets nothing more, the sender sees no difference (private: %s)', async (isPrivate) => {
    await setPrivate(owner, isPrivate);
    const other = await newUser('other');
    const waiting = await open(other, owner);
    await write(other, waiting, 'hi');
    await write(stranger, talk, 'hi');
    await decline().expect(204);
    await decline().expect(204);
    expect(await sideOfSender(stranger, talk)).toBe(await sideOfSender(other, waiting));

    expect(await placeOf(owner)).toBe('nowhere');
    expect((await messages(owner, talk)).texts).toEqual([]);
    expect(await see(owner, talk)).toMatchObject({ last: null, isUnread: false, isRequest: false });
    expect(await counts(owner)).toEqual({ unread: 0, requests: 1 }); // only the other one
    await accept().expect(404);
  });

  it('[013-AC20] only a request can be declined', async () => {
    await write(stranger, talk);
    await decline(stranger).expect(404);
    await accept().expect(204);
    await decline().expect(404);
    expect(await placeOf(owner)).toBe('main');
  });

  it.each(['write', 'follow'])('[013-AC21] the owner changes his mind: %s', async (how) => {
    await write(stranger, talk, 'old');
    await decline().expect(204);
    await write(stranger, talk, 'hidden');
    if (how === 'write') await write(owner, talk, 'hello');
    else await follow(owner, stranger);

    const mine = how === 'write' ? ['hello'] : [];
    expect((await messages(owner, talk)).texts).toEqual(mine);
    expect(await placeOf(owner)).toBe(how === 'write' ? 'main' : 'nowhere');
    expect((await counts(owner)).unread).toBe(0);

    const { id, number } = await write(stranger, talk, 'new');
    expect(await placeOf(owner)).toBe('main');
    expect((await messages(owner, talk)).texts).toEqual(['new', ...mine]);
    expect((await see(stranger, talk)).seenId).toBeNull(); // the hidden ones were never seen
    await owner.put(`/api/conversations/${talk}/read`, { number }).expect(204);
    expect((await see(stranger, talk)).seenId).toBe(id);
  });
});
