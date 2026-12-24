// Подписки: проверяем настоящими запросами к серверу.
import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/core/prisma.js';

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

const send = (method: 'put' | 'delete', path: string, who: Person) =>
  request(app)[method](path).set('Origin', ORIGIN).set('Cookie', who.cookie);
const follow = (who: Person, id: string) => send('put', `/api/users/${id}/follow`, who);
const unfollow = (who: Person, id: string) => send('delete', `/api/users/${id}/follow`, who);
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
});
