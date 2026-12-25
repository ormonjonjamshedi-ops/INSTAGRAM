import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { brevoMail, type Mail } from '../src/core/mail.js';
import { prisma } from '../src/core/prisma.js';
import { newUser, ORIGIN, PASSWORD } from './support/people.js';

const MINUTE = 60_000;
const db = prisma();
const email = 'anna@example.com';
const anna = { fullName: 'Anna', username: 'anna.k', phone: '+992901234567', email, password: PASSWORD };

let letters: Mail[];
let isMailBroken: boolean;
const app = createApp(db, ORIGIN, async (mail) => {
  if (isMailBroken) throw new Error('no mail');
  letters.push(mail);
});

const post = (path: string, body: object) => request(app).post(`/api/auth${path}`).set('Origin', ORIGIN).send(body);
const ask = (to = email, language = 'tg') => post('/email-code', { email: to, language });
const checkIt = (code: string, to = email) => post('/email-code/check', { email: to, code });
const register = (code?: string, changes: object = {}) => post('/register', { ...anna, code, ...changes });
const lastCode = () => /\d{6}/.exec(letters.at(-1)!.text)![0];
const wrong = () => (lastCode() === '000000' ? '111111' : '000000');
const errorOf = (res: request.Response) => [res.status, res.body.error?.code];

/** Moves every time of the row into the past, as if this many minutes had gone by. */
async function pass(minutes: number) {
  const row = await db.emailCode.findUniqueOrThrow({ where: { email } });
  const earlier = (date: Date) => new Date(date.getTime() - minutes * MINUTE);
  await db.emailCode.update({ where: { email }, data: { sentAt: earlier(row.sentAt), expiresAt: earlier(row.expiresAt), hourStart: earlier(row.hourStart) } });
}

beforeEach(async () => {
  letters = [];
  isMailBroken = false;
  await db.user.deleteMany();
  await db.emailCode.deleteMany();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('sending the code', () => {
  it('[027-AC1] a code of six digits goes to the email', async () => {
    const res = await ask('Anna@Example.COM');
    expect(res.status).toBe(200);
    expect(res.body.waitSec).toBeGreaterThan(55);
    expect(res.body.waitSec).toBeLessThanOrEqual(60);
    expect(letters).toHaveLength(1);
    expect(letters[0]!.to).toBe(email);
    expect(letters[0]!.text).toMatch(/: \d{6}\n/);
    expect((await request(app).get('/api/auth/options')).body).toEqual({ emailCode: true });
  });

  it('[027-AC13] the letter is in the language of the site', async () => {
    await ask('a@example.com', 'tg');
    await ask('b@example.com', 'ru');
    await ask('c@example.com', 'en');
    expect(letters.map(({ text }) => text.slice(0, 9))).toEqual(['Рамзи шум', 'Ваш код д', 'Your code']);
    expect((await ask('d@example.com', 'de')).status).toBe(400);
  });

  it('[027-AC8] a taken or a wrong email gets no letter', async () => {
    await newUser('anna'); // anna@example.com
    const taken = await ask();
    expect(taken.status).toBe(409);
    expect(taken.body.error.fields).toEqual({ email: 'EMAIL_TAKEN' });
    const bad = await ask('anna@');
    expect(bad.status).toBe(400);
    expect(bad.body.error.fields).toEqual({ email: 'INVALID' });
    expect(letters).toEqual([]);
  });

  it('[027-AC7] the next letter only after 60 seconds, the old code stops', async () => {
    await ask();
    const first = lastCode();
    const early = await ask();
    expect(errorOf(early)).toEqual([429, 'TOO_SOON']);
    expect(Number(early.body.error.fields.waitSec)).toBeGreaterThan(55);

    await pass(1);
    expect((await ask()).status).toBe(200);
    expect(letters).toHaveLength(2);
    if (first !== lastCode()) expect(errorOf(await checkIt(first))).toEqual([400, 'WRONG_CODE']);
    expect((await checkIt(lastCode())).status).toBe(204);
  });

  it('[027-AC7] five letters in an hour, then again after the hour', async () => {
    for (let i = 0; i < 5; i++) {
      expect((await ask()).status).toBe(200);
      await pass(2);
    }
    const sixth = await ask();
    expect(errorOf(sixth)).toEqual([429, 'TOO_SOON']);
    expect(Number(sixth.body.error.fields.waitSec)).toBeGreaterThan(49 * 60);
    await pass(50);
    expect((await ask()).status).toBe(200);
  });

  it('[027-AC7] many requests at once send one letter', async () => {
    const answers = await Promise.all(Array.from({ length: 8 }, () => ask()));
    expect(answers.filter((res) => res.status === 200)).toHaveLength(1);
    expect(letters).toHaveLength(1);
    await pass(1);
    await Promise.all(Array.from({ length: 8 }, () => ask()));
    expect(letters).toHaveLength(2);
  });

  it('[027-AC9] a letter that was not sent is explained, the next try is free', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    isMailBroken = true;
    expect(errorOf(await ask())).toEqual([502, 'MAIL_FAILED']);
    expect(JSON.stringify(log.mock.calls)).not.toContain(email);
    isMailBroken = false;
    expect((await ask()).status).toBe(200);
  });
});

describe('checking the code', () => {
  beforeEach(async () => {
    await ask();
  });

  it('[027-AC5] the code works 10 minutes', async () => {
    await pass(9.9);
    expect((await checkIt(lastCode())).status).toBe(204);
    await db.emailCode.deleteMany();
    await ask();
    await pass(10);
    expect(errorOf(await checkIt(lastCode()))).toEqual([400, 'CODE_EXPIRED']);
    expect(errorOf(await register(lastCode()))).toEqual([400, 'CODE_EXPIRED']);
  });

  it('[027-AC5] after the right code there are 30 minutes, and asking again does not add more', async () => {
    await checkIt(lastCode());
    await pass(29);
    expect((await checkIt(lastCode())).status).toBe(204);
    await pass(1);
    expect(errorOf(await register(lastCode()))).toEqual([400, 'CODE_EXPIRED']);
    expect(await db.user.count()).toBe(0);
  });

  it('[027-AC6] five wrong codes end the code', async () => {
    for (let i = 0; i < 4; i++) expect(errorOf(await checkIt(wrong()))).toEqual([400, 'WRONG_CODE']);
    expect(errorOf(await checkIt(wrong()))).toEqual([400, 'CODE_EXPIRED']);
    expect(errorOf(await checkIt(lastCode()))).toEqual([400, 'CODE_EXPIRED']);
  });

  it('[027-AC6] guesses at once and through the registration do not get more than five tries', async () => {
    const answers = await Promise.all([...Array(6)].flatMap(() => [checkIt(wrong()), register(wrong())]));
    expect(answers.filter((res) => res.body.error.code === 'WRONG_CODE')).toHaveLength(4);
    expect(errorOf(await register(lastCode()))).toEqual([400, 'CODE_EXPIRED']);
    expect(await db.user.count()).toBe(0);
  });
});

describe('registration with the code', () => {
  it('[027-AC3] the right code makes the account and logs in, and works only once', async () => {
    await ask();
    const code = lastCode();
    await checkIt(code);
    const res = await register(` ${code.slice(0, 3)} ${code.slice(3)}`);
    expect(res.status).toBe(201);
    expect(res.headers['set-cookie']?.[0]).toContain('session=');
    expect(await db.emailCode.count()).toBe(0);

    await db.user.deleteMany();
    expect(errorOf(await register(code))).toEqual([400, 'CODE_EXPIRED']);
  });

  it('[027-AC3] a mistake in the last step does not spend the code', async () => {
    await newUser('busy.name');
    await ask();
    for (let i = 0; i < 7; i++) expect((await register(lastCode(), { username: 'busy.name' })).status).toBe(409);
    expect((await register(lastCode())).status).toBe(201);
  });

  it('[027-AC4] no account without the right code of this email', async () => {
    const without = await register();
    expect(without.status).toBe(400);
    expect(without.body.error.fields).toEqual({ code: 'REQUIRED' });
    expect((await register('123456')).status).toBe(400); // nobody asked for a code

    await ask('other@example.com');
    const codeOfOther = lastCode();
    await ask();
    if (codeOfOther !== lastCode()) expect(errorOf(await register(codeOfOther))).toEqual([400, 'WRONG_CODE']);
    expect(errorOf(await register(wrong()))).toEqual([400, 'WRONG_CODE']);
    expect(await db.user.count()).toBe(0);
  });

  it('[027-AC11] a person who registered before logs in without a code', async () => {
    await newUser('anna');
    expect((await post('/login', { email, password: PASSWORD })).status).toBe(200);
  });

  it('[027-AC10] without the mail settings the registration needs no code', async () => {
    const old = createApp(db, ORIGIN);
    expect((await request(old).get('/api/auth/options')).body).toEqual({ emailCode: false });
    expect((await request(old).post('/api/auth/email-code').set('Origin', ORIGIN).send({ email, language: 'tg' })).status).toBe(404);
    expect((await request(old).post('/api/auth/register').set('Origin', ORIGIN).send(anna)).status).toBe(201);
  });
});

describe('secrets', () => {
  it('[027-AC12] the code is only in the letter: not in the database, answers or logs', async () => {
    const logs = (['log', 'error', 'warn'] as const).map((name) => vi.spyOn(console, name).mockImplementation(() => {}));
    const asked = await ask();
    const code = lastCode();
    const row = await db.emailCode.findUniqueOrThrow({ where: { email } });
    expect(row.codeHash).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/);
    const answers = [asked, await checkIt(wrong()), await checkIt(code), await register(code)];
    const seen = JSON.stringify([answers.map((res) => [res.body, res.headers]), logs.map((log) => log.mock.calls)]);
    expect(seen).not.toContain(row.codeHash);
    expect(JSON.stringify(answers.map((res) => res.body))).not.toContain(code);
  });

  it('[027-AC12] Brevo gets the address and the text, the logs get only the number of the answer', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const calls: [string, RequestInit][] = [];
    let status = 201;
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push([url, init]);
      return new Response(`{"message":"${email}"}`, { status });
    });
    const send = brevoMail({ apiKey: 'secret-key', from: 'lahza@example.com' });
    await send({ to: email, subject: 'S', text: 'one\ntwo' });
    const [url, init] = calls[0]!;
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.headers).toMatchObject({ 'api-key': 'secret-key' });
    expect(JSON.parse(String(init.body))).toEqual({
      sender: { name: 'Lahza', email: 'lahza@example.com' }, to: [{ email }], subject: 'S', textContent: 'one\ntwo', htmlContent: '<p>one<br>two</p>',
    });

    status = 401;
    await expect(send({ to: email, subject: 'S', text: 'T' })).rejects.toThrow('MAIL_REFUSED');
    expect(log.mock.calls).toEqual([['Brevo refused the letter:', 401]]);
  });
});
