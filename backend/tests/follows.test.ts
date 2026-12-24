// Подписки: проверяем настоящими запросами к серверу.
import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { canViewContent } from '../src/core/access.js';
import { prisma } from '../src/core/prisma.js';
import { followCounts } from '../src/modules/follows/follows.service.js';

const ORIGIN = 'http://localhost:5173';
const app = createApp();
const db = prisma();
let phone = 0;

type Person = { id: string; cookie: string };

/** Регистрирует человека и возвращает его id и cookie. */
async function person(username: string, isPrivate = false): Promise<Person> {
  phone += 1;
  const res = await request(app).post('/api/auth/register').set('Origin', ORIGIN).send({
    fullName: username,
    username,
    email: `${username}@example.com`,
    phone: `+99290${String(phone).padStart(7, '0')}`,
    password: 'long-password',
  });
  const id = res.body.user.id as string;
  if (isPrivate) await setPrivate(id, true);
  return { id, cookie: String(res.headers['set-cookie']?.[0]).split(';')[0]! };
}
const setPrivate = (id: string, isPrivate: boolean) => db.user.update({ where: { id }, data: { isPrivate } });

const send = (method: 'get' | 'post' | 'put' | 'delete', path: string, who: Person) =>
  request(app)[method](path).set('Origin', ORIGIN).set('Cookie', who.cookie);
const follow = (who: Person, id: string) => send('put', `/api/users/${id}/follow`, who);
const unfollow = (who: Person, id: string) => send('delete', `/api/users/${id}/follow`, who);
const requests = (who: Person, query = '') => send('get', `/api/me/follow-requests${query}`, who);
const answer = (who: Person, id: string, word: 'accept' | 'reject') =>
  send('post', `/api/me/follow-requests/${id}/${word}`, who);
const privacy = (who: Person) => send('get', '/api/me/privacy', who);
const choose = (who: Person, body: object) => send('put', '/api/me/privacy', who).send(body);
const list = (who: Person, username: string, side: 'followers' | 'following', query = '') =>
  send('get', `/api/users/${username}/${side}${query}`, who);
const suggestions = (who: Person, query = '') => send('get', `/api/users/suggestions${query}`, who);
const names = (res: request.Response) => res.body.items.map((item: { username: string }) => item.username);
const rows = () => db.follow.findMany({ select: { followerId: true, targetId: true, status: true } });

beforeEach(async () => {
  await db.user.deleteMany();
});

describe('follow', () => {
  it('[006-AC1] following an open account is active at once', async () => {
    const [anna, bek] = [await person('anna'), await person('bek')];
    const res = await follow(anna, bek.id);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ followState: 'following' });
    expect(await rows()).toEqual([{ followerId: anna.id, targetId: bek.id, status: 'ACCEPTED' }]);
  });

  it('[006-AC2] following a private account makes a request', async () => {
    const [anna, bek] = [await person('anna'), await person('bek', true)];
    expect((await follow(anna, bek.id)).body).toEqual({ followState: 'requested' });
    expect(await rows()).toEqual([{ followerId: anna.id, targetId: bek.id, status: 'PENDING' }]);
  });

  it('[006-AC3] a follow and a request can be cancelled', async () => {
    const [anna, bek, closed] = [await person('anna'), await person('bek'), await person('closed', true)];
    await follow(anna, bek.id);
    await follow(anna, closed.id);
    expect((await unfollow(anna, bek.id)).status).toBe(204);
    expect((await unfollow(anna, closed.id)).status).toBe(204);
    expect(await rows()).toEqual([]);
  });

  it('[006-AC3] cancelling removes only my own follow', async () => {
    const [anna, bek] = [await person('anna'), await person('bek')];
    await follow(anna, bek.id);
    await follow(bek, anna.id);
    await unfollow(anna, bek.id);
    expect(await rows()).toEqual([{ followerId: bek.id, targetId: anna.id, status: 'ACCEPTED' }]);
  });

  it('[006-AC4] nobody can follow himself', async () => {
    const anna = await person('anna');
    const res = await follow(anna, anna.id);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('CANNOT_FOLLOW_SELF');
    expect(await rows()).toEqual([]);
  });

  it('[006-AC5] repeating changes nothing, an accepted follow stays accepted', async () => {
    const [anna, bek, closed] = [await person('anna'), await person('bek'), await person('closed', true)];
    await follow(anna, bek.id);
    expect((await follow(anna, bek.id)).body).toEqual({ followState: 'following' });
    await setPrivate(bek.id, true);
    expect((await follow(anna, bek.id)).body).toEqual({ followState: 'following' });

    await follow(anna, closed.id);
    expect((await follow(anna, closed.id)).body).toEqual({ followState: 'requested' });
    expect(await rows()).toHaveLength(2);

    await unfollow(anna, bek.id);
    expect((await unfollow(anna, bek.id)).status).toBe(204);
  });

  it('[006-AC5] many clicks at once make one follow', async () => {
    const [anna, bek] = [await person('anna'), await person('bek')];
    const clicks = [follow(anna, bek.id), follow(anna, bek.id), follow(bek, anna.id), follow(anna, bek.id), follow(bek, anna.id)];
    for (const res of await Promise.all(clicks)) expect(res.status).toBe(200);
    expect(await rows()).toHaveLength(2);
  });

  it('[006-AC6] an old request becomes active when the account is open', async () => {
    const [anna, bek] = [await person('anna'), await person('bek', true)];
    await follow(anna, bek.id);
    await setPrivate(bek.id, false);
    expect((await follow(anna, bek.id)).body).toEqual({ followState: 'following' });
    expect(await rows()).toEqual([{ followerId: anna.id, targetId: bek.id, status: 'ACCEPTED' }]);
  });

  it('[006-AC28] an unknown person gives 404', async () => {
    const anna = await person('anna');
    const res = await follow(anna, 'nobody');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(await rows()).toEqual([]);
  });

  it('[006-AC28] a broken address gives 404 and not a server error', async () => {
    const anna = await person('anna');
    for (const res of [
      await follow(anna, '%00'),
      await unfollow(anna, '%00'),
      await answer(anna, '%00', 'accept'),
      await answer(anna, '%00', 'reject'),
      await list(anna, '%00', 'followers'),
      await send('delete', '/api/me/followers/%00', anna),
    ]) expect(res.status).toBe(404);
  });
});

describe('requests', () => {
  it('[006-AC7] the owner sees only his waiting requests, newest first', async () => {
    const [owner, other] = [await person('owner', true), await person('other', true)];
    const [first, second, friend] = [await person('first'), await person('second'), await person('friend')];
    await follow(first, owner.id);
    await follow(second, owner.id);
    await follow(second, other.id);
    await follow(friend, owner.id);
    await answer(owner, friend.id, 'accept');

    const res = await requests(owner);
    expect(res.status).toBe(200);
    // Ровно эти поля: почты, телефона и пароля в ответе нет.
    expect(res.body).toEqual({
      items: [
        { id: second.id, username: 'second', fullName: 'second', avatarUrl: null },
        { id: first.id, username: 'first', fullName: 'first', avatarUrl: null },
      ],
      nextCursor: null,
      total: 2,
    });
  });

  it('[006-AC7] the list comes ten at a time without repeats, also with equal dates', async () => {
    const owner = await person('owner', true);
    const users = await db.user.createManyAndReturn({
      data: Array.from({ length: 23 }, (_, i) => ({
        fullName: `n${i}`, username: `user${i}`, email: `u${i}@example.com`, phone: `+7000000${i}`, passwordHash: 'x',
      })),
      select: { id: true },
    });
    const createdAt = new Date();
    await db.follow.createMany({
      data: users.map(({ id }) => ({ followerId: id, targetId: owner.id, status: 'PENDING' as const, createdAt })),
    });

    const seen: string[] = [];
    const sizes: number[] = [];
    let cursor: string | null = '';
    while (cursor !== null) {
      const { body } = await requests(owner, cursor && `?cursor=${cursor}`);
      sizes.push(body.items.length);
      seen.push(...body.items.map((item: { id: string }) => item.id));
      cursor = body.nextCursor;
    }
    expect(sizes).toEqual([10, 10, 3]);
    expect(new Set(seen).size).toBe(23);
  });

  it('[006-AC7] a bad page is refused', async () => {
    const owner = await person('owner');
    for (const query of ['?limit=0', '?limit=11', '?limit=abc', '?cursor=abc']) {
      expect((await requests(owner, query)).status).toBe(400);
    }
  });

  it('[006-AC8] accept makes a follower', async () => {
    const [owner, anna] = [await person('owner', true), await person('anna')];
    await follow(anna, owner.id);
    expect((await answer(owner, anna.id, 'accept')).status).toBe(204);
    expect(await rows()).toEqual([{ followerId: anna.id, targetId: owner.id, status: 'ACCEPTED' }]);
    expect((await requests(owner)).body.items).toEqual([]);
  });

  it('[006-AC9] reject removes the request and a new one is possible', async () => {
    const [owner, anna] = [await person('owner', true), await person('anna')];
    await follow(anna, owner.id);
    expect((await answer(owner, anna.id, 'reject')).status).toBe(204);
    expect(await rows()).toEqual([]);
    expect((await follow(anna, owner.id)).body).toEqual({ followState: 'requested' });
  });

  it('[006-AC10] the number follows accept, reject and cancel', async () => {
    const owner = await person('owner', true);
    const [a, b, c] = [await person('aaa'), await person('bbb'), await person('ccc')];
    const total = async () => (await requests(owner, '?limit=1')).body.total;
    for (const who of [a, b, c]) await follow(who, owner.id);
    expect(await total()).toBe(3);
    await answer(owner, a.id, 'accept');
    expect(await total()).toBe(2);
    await answer(owner, b.id, 'reject');
    expect(await total()).toBe(1);
    await unfollow(c, owner.id);
    expect(await total()).toBe(0);
  });

  it('[006-AC11] a request of someone else cannot be accepted', async () => {
    const [owner, anna, thief] = [await person('owner', true), await person('anna'), await person('thief')];
    await follow(anna, owner.id);
    for (const who of [thief, anna]) {
      expect((await answer(who, anna.id, 'accept')).status).toBe(404);
      expect((await answer(who, anna.id, 'reject')).status).toBe(404);
    }
    expect(await rows()).toEqual([{ followerId: anna.id, targetId: owner.id, status: 'PENDING' }]);
  });

  it('[006-AC11] reject does not remove an accepted follower', async () => {
    const [owner, anna] = [await person('owner'), await person('anna')];
    await follow(anna, owner.id);
    expect((await answer(owner, anna.id, 'reject')).status).toBe(404);
    expect(await rows()).toHaveLength(1);
  });
});

describe('privacy', () => {
  it('[006-AC12] a new account is open', async () => {
    expect((await privacy(await person('anna'))).body).toEqual({ isPrivate: false });
  });

  it('[006-AC13] the choice is stored, only for me', async () => {
    const [anna, bek] = [await person('anna'), await person('bek')];
    const res = await choose(anna, { isPrivate: true });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ isPrivate: true });
    expect((await privacy(anna)).body).toEqual({ isPrivate: true });
    expect((await privacy(bek)).body).toEqual({ isPrivate: false });

    await choose(anna, { isPrivate: false });
    expect((await privacy(anna)).body).toEqual({ isPrivate: false });
  });

  it('[006-AC13] a wrong choice is refused', async () => {
    const anna = await person('anna');
    for (const body of [{}, { isPrivate: 'yes' }, { isPrivate: true, role: 'ADMIN' }]) {
      expect((await choose(anna, body)).status).toBe(400);
    }
    expect((await privacy(anna)).body).toEqual({ isPrivate: false });
  });

  it('[006-AC14] opening keeps the requests waiting', async () => {
    const owner = await person('owner', true);
    const [first, second] = [await person('first'), await person('second')];
    await follow(first, owner.id);
    await follow(second, owner.id);
    await choose(owner, { isPrivate: false });
    expect((await requests(owner)).body.total).toBe(2);

    // Один подписался сам: второй запрос всё ещё ждёт.
    await follow(first, owner.id);
    expect((await requests(owner)).body.total).toBe(1);
  });

  it('[006-AC15] closing keeps the followers', async () => {
    const [owner, anna] = [await person('owner'), await person('anna')];
    await follow(anna, owner.id);
    await choose(owner, { isPrivate: true });
    expect(await rows()).toEqual([{ followerId: anna.id, targetId: owner.id, status: 'ACCEPTED' }]);
  });
});

describe('followers and following', () => {
  it('[006-AC16] lists show accepted follows only, newest first', async () => {
    const [owner, anna, bek] = [await person('owner'), await person('anna'), await person('bek')];
    const waiting = await person('waiting');
    await follow(anna, owner.id);
    await follow(bek, owner.id);
    await follow(owner, anna.id);
    await follow(owner, bek.id);
    await setPrivate(owner.id, true);
    await follow(waiting, owner.id);

    expect(names(await list(anna, 'owner', 'followers'))).toEqual(['bek', 'anna']);
    expect(names(await list(anna, 'Owner', 'following'))).toEqual(['bek', 'anna']);
    expect(names(await list(owner, 'owner', 'followers'))).toEqual(['bek', 'anna']);
    expect((await list(anna, 'nobody', 'followers')).status).toBe(404);
  });

  it('[006-AC16] every person comes with my button and without private data', async () => {
    const [me, owner] = [await person('me.me'), await person('owner')];
    const people = [await person('friend'), await person('closed', true), await person('opened', true), await person('new.one')];
    // Даты задаём сами: на быстром компьютере подписки попадают в одну миллисекунду.
    for (const [i, { id }] of people.entries()) {
      const createdAt = new Date(2026, 0, 1 + i);
      await db.follow.create({ data: { followerId: owner.id, targetId: id, status: 'ACCEPTED', createdAt } });
    }
    const [friend, closed, opened, fresh] = people as [Person, Person, Person, Person];
    for (const { id } of [friend, closed, opened]) await follow(me, id);
    await setPrivate(opened.id, false);

    const { body } = await list(me, 'owner', 'following');
    const card = (id: string, username: string, followState: string) => ({ id, username, fullName: username, avatarUrl: null, followState });
    expect(body.items).toEqual([
      card(fresh.id, 'new.one', 'none'),
      card(opened.id, 'opened', 'none'),
      card(closed.id, 'closed', 'requested'),
      card(friend.id, 'friend', 'following'),
    ]);
  });

  it('[006-AC16] both lists come ten at a time without repeats', async () => {
    const owner = await person('owner');
    const users = await db.user.createManyAndReturn({
      data: Array.from({ length: 11 }, (_, i) => ({
        fullName: `n${i}`, username: `user${i}`, email: `u${i}@example.com`, phone: `+7000000${i}`, passwordHash: 'x',
      })),
      select: { id: true },
    });
    const [createdAt, status] = [new Date(), 'ACCEPTED' as const];
    await db.follow.createMany({
      data: users.flatMap(({ id }) => [
        { followerId: id, targetId: owner.id, status, createdAt },
        { followerId: owner.id, targetId: id, status, createdAt },
      ]),
    });
    for (const side of ['followers', 'following'] as const) {
      const first = await list(owner, 'owner', side);
      const second = await list(owner, 'owner', side, `?cursor=${first.body.nextCursor}`);
      expect(first.body.items).toHaveLength(10);
      expect(second.body.items).toHaveLength(1);
      expect(second.body.nextCursor).toBeNull();
      expect(new Set([...names(first), ...names(second)]).size).toBe(11);
    }
  });

  it('[006-AC17] a removed follower loses access to a private account', async () => {
    const [owner, anna, bek] = [await person('owner'), await person('anna'), await person('bek')];
    await follow(anna, owner.id);
    await follow(bek, owner.id);
    await setPrivate(owner.id, true);
    expect(await canViewContent(db, anna.id, owner.id)).toBe(true);

    expect((await send('delete', `/api/me/followers/${anna.id}`, owner)).status).toBe(204);
    expect(await canViewContent(db, anna.id, owner.id)).toBe(false);
    expect((await list(anna, 'owner', 'followers')).status).toBe(403);
    expect(names(await list(owner, 'owner', 'followers'))).toEqual(['bek']);
  });

  it('[006-AC18] a stranger gets no lists of a private account', async () => {
    const [owner, friend] = [await person('owner', true), await person('friend')];
    const [stranger, waiting] = [await person('stranger'), await person('waiting')];
    await follow(owner, friend.id);
    await follow(waiting, owner.id);
    for (const who of [stranger, waiting]) {
      for (const side of ['followers', 'following'] as const) {
        const res = await list(who, 'owner', side);
        expect(res.status).toBe(403);
        expect(res.body).toEqual({ error: { code: 'PRIVATE_ACCOUNT' } });
      }
    }
  });

  it('[006-AC29] counts have accepted follows only', async () => {
    const [owner, anna, waiting] = [await person('owner'), await person('anna'), await person('waiting')];
    const closed = await person('closed', true);
    await follow(anna, owner.id);
    await follow(owner, anna.id);
    await follow(owner, closed.id);
    await setPrivate(owner.id, true);
    await follow(waiting, owner.id);
    expect(await followCounts(db, owner.id)).toEqual({ followers: 1, following: 1 });
  });
});

describe('suggestions', () => {
  it('[006-AC21] suggestions are new first, without me and my follows', async () => {
    const [anna, me] = [await person('anna'), await person('me.me')];
    const [bek, friend] = [await person('bek'), await person('friend')];
    await follow(me, friend.id);
    await follow(anna, me.id); // подписка на меня человека не прячет

    const res = await suggestions(me);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      items: [
        { id: bek.id, username: 'bek', fullName: 'bek', avatarUrl: null, followState: 'none' },
        { id: anna.id, username: 'anna', fullName: 'anna', avatarUrl: null, followState: 'none' },
      ],
      nextCursor: null,
    });
  });

  it('[006-AC21] ten at a time without repeats, and limit=5 for the right column', async () => {
    const me = await person('me.me');
    const createdAt = new Date();
    await db.user.createMany({
      data: Array.from({ length: 13 }, (_, i) => ({
        fullName: `n${i}`, username: `user${i}`, email: `u${i}@example.com`, phone: `+7000000${i}`, passwordHash: 'x', createdAt,
      })),
    });
    expect((await suggestions(me, '?limit=5')).body.items).toHaveLength(5);
    const first = await suggestions(me);
    const second = await suggestions(me, `?cursor=${first.body.nextCursor}`);
    expect(first.body.items).toHaveLength(10);
    expect(second.body.items).toHaveLength(3);
    expect(second.body.nextCursor).toBeNull();
    expect(new Set([...names(first), ...names(second)]).size).toBe(13);
  });

  it('[006-AC22] a waiting person stays with the right state', async () => {
    const [me, closed] = [await person('me.me'), await person('closed', true)];
    await follow(me, closed.id);
    expect((await suggestions(me)).body.items[0]).toMatchObject({ username: 'closed', followState: 'requested' });
    await setPrivate(closed.id, false);
    expect((await suggestions(me)).body.items[0]).toMatchObject({ username: 'closed', followState: 'none' });
    await follow(me, closed.id);
    expect((await suggestions(me)).body.items).toEqual([]);
  });
});

describe('guest', () => {
  it('[006-AC26] a guest gets 401 everywhere', async () => {
    const anna = await person('anna');
    const guest: Person = { id: '', cookie: '' };
    const all = [
      follow(guest, anna.id),
      unfollow(guest, anna.id),
      requests(guest),
      answer(guest, anna.id, 'accept'),
      answer(guest, anna.id, 'reject'),
      privacy(guest),
      choose(guest, { isPrivate: true }),
      list(guest, 'anna', 'followers'),
      list(guest, 'anna', 'following'),
      send('delete', `/api/me/followers/${anna.id}`, guest),
      suggestions(guest),
    ];
    for (const res of await Promise.all(all)) {
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: { code: 'UNAUTHENTICATED' } });
    }
  });
});
