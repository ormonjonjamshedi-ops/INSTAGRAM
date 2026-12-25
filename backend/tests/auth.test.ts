import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/core/prisma.js';

const ORIGIN = 'http://localhost:5173';
const DAY = 24 * 60 * 60 * 1000;
const app = createApp();
const db = prisma();

const anna = {
  fullName: 'Анна Каримова',
  username: 'anna.k',
  phone: '+992901234567',
  email: 'anna@example.com',
  password: 'first-password',
};

type Body = Record<string, unknown>;
const post = (path: string, body: Body = {}, cookie = '') =>
  request(app).post(path).set('Origin', ORIGIN).set('Cookie', cookie).send(body);
const register = (changes: Body = {}) => post('/api/auth/register', { ...anna, ...changes });
const login = (password = anna.password, email = anna.email) => post('/api/auth/login', { email, password });
const me = (cookie: string) => request(app).get('/api/me').set('Cookie', cookie);
const cookieOf = (res: request.Response) => String(res.headers['set-cookie']?.[0]).split(';')[0]!;

beforeEach(async () => {
  await db.user.deleteMany();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('session', () => {
  it('[002-AC8] session lives 7 days and then gives 401', async () => {
    const res = await register();
    expect(res.headers['set-cookie']?.[0]).toContain(`Max-Age=${7 * 24 * 60 * 60}`);
    const cookie = cookieOf(res);
    expect((await me(cookie)).status).toBe(200);

    const session = await db.session.findFirstOrThrow();
    const left = session.expiresAt.getTime() - Date.now();
    expect(left).toBeGreaterThan(7 * DAY - 60_000);
    expect(left).toBeLessThanOrEqual(7 * DAY);

    await db.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    const late = await me(cookie);
    expect(late.status).toBe(401);
    expect(late.body).toEqual({ error: { code: 'UNAUTHENTICATED' } });
  });

  it('[002-AC8] a guest or an invented session gets 401', async () => {
    expect((await me('')).status).toBe(401);
    expect((await me('session=invented')).status).toBe(401);
  });

  it('[002-AC18] only a hash is stored and nothing secret is returned or logged', async () => {
    const logs = [vi.spyOn(console, 'log'), vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
    const created = await register();
    const entered = await login();
    await login('wrong-password');
    const mine = await me(cookieOf(entered));

    const user = await db.user.findUniqueOrThrow({ where: { email: anna.email } });
    expect(user.passwordHash).not.toContain(anna.password);
    const token = cookieOf(entered).split('=')[1]!;
    expect(JSON.stringify(await db.session.findMany())).not.toContain(token);

    const seen = JSON.stringify([created.body, entered.body, mine.body, logs.map((log) => log.mock.calls)]);
    for (const secret of [anna.password, 'wrong-password', user.passwordHash, 'passwordHash', token]) {
      expect(seen).not.toContain(secret);
    }
    expect(entered.headers['set-cookie']?.[0]).toMatch(/HttpOnly; SameSite=Lax/);
  });

  it('[002-AC18] the cookie is Secure on an https site', async () => {
    const res = await request(createApp(db, 'https://lahza.example'))
      .post('/api/auth/register')
      .set('Origin', 'https://lahza.example')
      .send(anna);
    expect(res.status).toBe(201);
    expect(res.headers['set-cookie']?.[0]).toContain('Secure');
  });

  it('[002-AC19] foreign origin is refused', async () => {
    for (const origin of ['https://evil.example', '']) {
      const res = await request(app).post('/api/auth/register').set('Origin', origin).send(anna);
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: { code: 'BAD_ORIGIN' } });
    }
    expect((await request(app).post('/api/auth/register').send(anna)).status).toBe(403);
    expect(await db.user.count()).toBe(0);
  });
});

describe('registration', () => {
  it('[002-AC1] registration creates an account and a session', async () => {
    const res = await register();
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ user: {
      id: expect.any(String), fullName: anna.fullName, username: anna.username, email: anna.email, phone: anna.phone,
      bio: '', birthDate: null, phoneVisible: false, avatarUrl: null, isAdmin: false,
    } });
    expect((await me(cookieOf(res))).body).toEqual(res.body);
  });

  it.each([
    [{ fullName: '  ' }, { fullName: 'REQUIRED' }],
    [{ password: '1234567' }, { password: 'TOO_SHORT' }],
    [{ username: 'ab' }, { username: 'INVALID' }],
    [{ username: 'a'.repeat(31) }, { username: 'INVALID' }],
    [{ username: 'an na' }, { username: 'INVALID' }],
    [{ username: 'анна' }, { username: 'INVALID' }],
    [{ username: undefined, password: '' }, { username: 'REQUIRED', password: 'REQUIRED' }],
    [{ role: 'ADMIN' }, { role: 'INVALID' }],
  ])('[002-AC2] bad name, username or password is refused by field: %j', async (changes, fields) => {
    const res = await register(changes);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: 'VALIDATION_ERROR', fields } });
    expect(await db.user.count()).toBe(0);
  });

  it('[002-AC2] a broken body is refused, not a server error', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'application/json')
      .send('{"fullName":');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: 'VALIDATION_ERROR' } });
  });

  it('[002-AC3] username and email are stored in lower case', async () => {
    const res = await register({ username: 'Anna.K', email: 'Anna@Example.COM' });
    expect(res.body.user).toMatchObject({ username: 'anna.k', email: 'anna@example.com' });
    expect((await login(anna.password, 'ANNA@example.com')).status).toBe(200);
  });

  it.each([
    [{ email: 'anna.example.com' }, { email: 'INVALID' }],
    [{ phone: '992901234567' }, { phone: 'INVALID' }],
    [{ phone: '+1234567' }, { phone: 'INVALID' }],
    [{ phone: '+1234567890123456' }, { phone: 'INVALID' }],
  ])('[002-AC4] bad email or phone is refused by field: %j', async (changes, fields) => {
    const res = await register(changes);
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toEqual(fields);
  });

  it('[002-AC4] phones with 8 and 15 digits are accepted', async () => {
    expect((await register({ phone: '+12345678' })).status).toBe(201);
    const second = { username: 'second', email: 'second@example.com', phone: '+123456789012345' };
    expect((await register(second)).status).toBe(201);
  });

  it('[002-AC5] taken fields are named, also in a race', async () => {
    await register();
    const all = await register({ username: 'ANNA.K' });
    expect(all.status).toBe(409);
    expect(all.body).toEqual({
      error: { code: 'CONFLICT', fields: { username: 'USERNAME_TAKEN', email: 'EMAIL_TAKEN', phone: 'PHONE_TAKEN' } },
    });
    const one = await register({ username: 'other', phone: '+992900000000' });
    expect(one.body.error.fields).toEqual({ email: 'EMAIL_TAKEN' });

    const same = { username: 'racer', email: 'racer@example.com', phone: '+992911111111' };
    const race = await Promise.all([register(same), register(same), register(same)]);
    expect(race.map((res) => res.status).sort()).toEqual([201, 409, 409]);
    expect(race.find((res) => res.status === 409)?.body.error.fields.username).toBe('USERNAME_TAKEN');
  });
});

describe('login', () => {
  beforeEach(async () => {
    await register();
  });

  it('[002-AC6] login with email and password', async () => {
    const res = await login();
    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe('anna.k');
    expect((await me(cookieOf(res))).status).toBe(200);
  });

  it('[002-AC7] unknown email, wrong password and username look the same', async () => {
    const answers = [await login('wrong-password'), await login(anna.password, 'nobody@example.com'), await login(anna.password, anna.username)];
    for (const res of answers) {
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: { code: 'INVALID_CREDENTIALS' } });
      expect(res.headers['set-cookie']).toBeUndefined();
    }
  });

  it('[002-AC9] logout ends only this session', async () => {
    const first = cookieOf(await login());
    const second = cookieOf(await login());
    const res = await post('/api/auth/logout', {}, first);
    expect(res.status).toBe(204);
    expect(res.headers['set-cookie']?.[0]).toContain('session=;');
    expect((await me(first)).status).toBe(401);
    expect((await me(second)).status).toBe(200);
  });

  it('[002-AC10] five wrong passwords lock the account', async () => {
    for (let i = 0; i < 4; i++) expect((await login('wrong-password')).status).toBe(401);
    expect((await login('wrong-password')).status).toBe(423);
    const locked = await login();
    expect(locked.status).toBe(423);
    expect(locked.body).toEqual({ error: { code: 'ACCOUNT_LOCKED' } });
    const user = await db.user.findUniqueOrThrow({ where: { email: anna.email } });
    const minutes = (user.lockedUntil!.getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(14.5);
    expect(minutes).toBeLessThanOrEqual(15);
  });

  it('[002-AC10] parallel guesses do not get more than five tries', async () => {
    const answers = await Promise.all(Array.from({ length: 12 }, () => login('wrong-password')));
    expect(answers.filter((res) => res.status === 401)).toHaveLength(4);
    expect((await login()).status).toBe(423);
  });

  it('[002-AC11] the count restarts after the lock and after a login', async () => {
    for (let i = 0; i < 4; i++) await login('wrong-password');
    expect((await login()).status).toBe(200);
    for (let i = 0; i < 4; i++) expect((await login('wrong-password')).status).toBe(401);
    await login('wrong-password');

    await db.user.updateMany({ data: { lockedUntil: new Date(Date.now() - 1000) } });
    for (let i = 0; i < 4; i++) expect((await login('wrong-password')).status).toBe(401);
    expect((await login()).status).toBe(200);
  });
});

describe('password change', () => {
  let cookie: string;
  const change = (currentPassword: string, newPassword: string, as = cookie) =>
    post('/api/auth/password', { currentPassword, newPassword }, as);

  beforeEach(async () => {
    cookie = cookieOf(await register());
  });

  it('[002-AC12] new password ends other sessions', async () => {
    const other = cookieOf(await login());
    expect((await change(anna.password, 'second-password')).status).toBe(204);
    expect((await me(cookie)).status).toBe(200);
    expect((await me(other)).status).toBe(401);
    expect((await login()).status).toBe(401);
    expect((await login('second-password')).status).toBe(200);
  });

  it('[002-AC13] wrong old or short new password is refused', async () => {
    const wrong = await change('wrong-password', 'second-password');
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.fields).toEqual({ currentPassword: 'WRONG_PASSWORD' });
    const short = await change(anna.password, '1234567');
    expect(short.status).toBe(400);
    expect(short.body.error.fields).toEqual({ newPassword: 'TOO_SHORT' });
    expect((await login()).status).toBe(200);
  });

  it('[002-AC12] a guest cannot change a password', async () => {
    expect((await change(anna.password, 'second-password', '')).status).toBe(401);
  });
});
