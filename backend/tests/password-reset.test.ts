import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import type { Mail } from '../src/core/mail.js';
import { addLine, removeLine } from '../src/modules/live/live.hub.js';
import { app as appWithoutMail, db, newUser, ORIGIN, PASSWORD, type TestUser } from './support/people.js';

const MINUTE = 60_000;
const NEW = 'second-password';
let letters: Mail[];
const send = vi.fn(async (mail: Mail) => void letters.push(mail));
const app = createApp(db, ORIGIN, send);

const post = (path: string, body: object, to = app) => request(to).post(`/api/auth${path}`).set('Origin', ORIGIN).send(body);
const ask = (email: string, language = 'tg') => post('/reset', { email, language });
const checkIt = (email: string, code: string) => post('/reset/check', { email, code });
const change = (email: string, code: string, newPassword = NEW) => post('/reset/password', { email, code, newPassword });
const login = (user: TestUser, password: string) => post('/login', { email: user.email, password });
const lastCode = () => /\d{6}/.exec(letters.at(-1)!.text)![0];
const wrong = () => (lastCode() === '000000' ? '111111' : '000000');
const errorOf = (res: request.Response) => [res.status, res.body.error?.code];

/** Asks for a code and waits for the letter: it goes out after the answer. */
async function getCode(user: TestUser): Promise<string> {
  const before = letters.length;
  await ask(user.email).expect(200);
  await vi.waitFor(() => expect(letters).toHaveLength(before + 1));
  return lastCode();
}
/** Long enough for a letter that must not come. */
const pause = () => new Promise((resolve) => setTimeout(resolve, 150));

/** Moves the times of the code into the past, as if this many minutes had gone by. */
async function pass(email: string, minutes: number) {
  const where = { email: `reset:${email}` };
  const row = await db.emailCode.findUniqueOrThrow({ where });
  const earlier = (date: Date) => new Date(date.getTime() - minutes * MINUTE);
  await db.emailCode.update({ where, data: { sentAt: earlier(row.sentAt), expiresAt: earlier(row.expiresAt), hourStart: earlier(row.hourStart) } });
}

let anna: TestUser;
beforeEach(async () => {
  letters = [];
  send.mockClear();
  await db.user.deleteMany();
  await db.emailCode.deleteMany();
  anna = await newUser('anna');
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('the letter', () => {
  it('[030-AC1] a code of six digits goes to the email of the account', async () => {
    const res = await ask('  ANNA@example.com ').expect(200);
    expect(res.body.waitSec).toBeGreaterThan(55);
    await vi.waitFor(() => expect(letters).toHaveLength(1));
    expect(letters[0]!.to).toBe('anna@example.com');
    expect(letters[0]!.text).toMatch(/: \d{6}\n/);
    expect(letters[0]!.text).not.toContain('http');
  });

  it.each([['tg', 'пароли нав'], ['ru', 'нового пароля'], ['en', 'new password']])('[030-AC1] the letter is in %s', async (language, text) => {
    await ask(anna.email, language).expect(200);
    await vi.waitFor(() => expect(letters[0]?.text).toContain(text));
  });

  it('[030-AC1] a text that is not an email is refused', async () => {
    expect((await ask('anna').expect(400)).body.error.fields).toEqual({ email: 'INVALID' });
  });

  it('[030-AC5] an unknown, a banned and a demo account get the same answers in every step and no letter', async () => {
    const banned = await newUser('banned');
    await db.user.update({ where: { id: banned.id }, data: { bannedAt: new Date() } });
    const demo = await newUser('demo');
    await db.user.update({ where: { id: demo.id }, data: { email: 'demo@lahza.example' } });

    const walk = async (email: string, code: string) => {
      const asked = await ask(email);
      const again = await ask(email);
      const tries = [];
      for (let i = 0; i < 4; i++) tries.push(errorOf(await checkIt(email, code)));
      tries.push(errorOf(await change(email, code)), errorOf(await checkIt(email, code)));
      return [asked.status, Object.keys(asked.body), errorOf(again), ...tries];
    };
    await getCode(anna);
    const bad = wrong();
    await db.emailCode.deleteMany();
    letters = [];
    for (const email of ['nobody@example.com', banned.email, 'demo@lahza.example']) {
      expect(await walk(email, bad)).toEqual([200, ['waitSec'], [429, 'TOO_SOON'],
        ...Array(4).fill([400, 'WRONG_CODE']), [400, 'CODE_EXPIRED'], [400, 'CODE_EXPIRED']]);
    }
    await pause();
    expect(letters).toEqual([]);
  });

  it('[030-AC5] the answer does not wait for the letter, and its error is not shown', async () => {
    const shown = vi.spyOn(console, 'error').mockImplementation(() => {});
    send.mockRejectedValueOnce(new Error('secret anna@example.com'));
    await ask(anna.email).expect(200);
    await vi.waitFor(() => expect(shown).toHaveBeenCalled());
    expect(JSON.stringify(shown.mock.calls)).not.toMatch(/secret|anna@/);
    await vi.waitFor(async () => expect(await db.emailCode.count()).toBe(0)); // the next try is free
  });

  it('[030-AC4] a new code after 60 seconds, not more than five in an hour', async () => {
    await getCode(anna);
    expect(errorOf(await ask(anna.email))).toEqual([429, 'TOO_SOON']);
    for (let i = 0; i < 4; i++) {
      await pass(anna.email, 2);
      await getCode(anna);
    }
    await pass(anna.email, 2);
    const sixth = await ask(anna.email);
    expect(errorOf(sixth)).toEqual([429, 'TOO_SOON']);
    expect(Number(sixth.body.error.fields.waitSec)).toBeGreaterThan(45 * 60);
  });

  it('[030-AC4] many requests at once send one letter', async () => {
    await Promise.all(Array.from({ length: 8 }, () => ask(anna.email)));
    await pause();
    expect(letters).toHaveLength(1);
  });
});

describe('the new password', () => {
  it('[030-AC2] [030-AC3] the right code changes the password and ends all sessions, only once', async () => {
    const terminate = vi.fn();
    const line = { send: vi.fn(), terminate };
    addLine(line, { userId: anna.id, tokenHash: 'x' });
    const code = await getCode(anna);
    await checkIt(anna.email, code).expect(204);
    await change(anna.email, code).expect(204);
    removeLine(line);
    expect(terminate).toHaveBeenCalled();
    await anna.get('/api/me').expect(401);
    await login(anna, PASSWORD).expect(401);
    await login(anna, NEW).expect(200);
    expect(errorOf(await change(anna.email, code, 'third-password'))).toEqual([400, 'CODE_EXPIRED']);
  });

  it('[030-AC3] a locked account is open again', async () => {
    await db.user.update({ where: { id: anna.id }, data: { failedLoginCount: 5, lockedUntil: new Date(Date.now() + 15 * MINUTE) } });
    await login(anna, PASSWORD).expect(423);
    await change(anna.email, await getCode(anna)).expect(204);
    await login(anna, NEW).expect(200);
  });

  it('[030-AC3] a short password is refused and does not take a try', async () => {
    const code = await getCode(anna);
    for (let i = 0; i < 6; i++) {
      expect((await change(anna.email, code, 'short').expect(400)).body.error.fields).toEqual({ newPassword: 'TOO_SHORT' });
    }
    await change(anna.email, code).expect(204);
  });

  it('[030-AC3] without the right code of this email nothing changes', async () => {
    const bobur = await newUser('bobur');
    expect(errorOf(await change(anna.email, '123456'))).toEqual([400, 'CODE_EXPIRED']); // nobody asked
    const code = await getCode(anna);
    expect(errorOf(await change(anna.email, wrong()))).toEqual([400, 'WRONG_CODE']);
    expect(errorOf(await change(bobur.email, code))).toEqual([400, 'CODE_EXPIRED']);
    await login(anna, PASSWORD).expect(200);
    await login(bobur, PASSWORD).expect(200);
  });

  it('[030-AC3] a code of the registration does not change a password, and the code of the password makes no account', async () => {
    const email = 'new@example.com';
    await post('/email-code', { email, language: 'tg' }).expect(200);
    const code = lastCode();
    expect(errorOf(await change(email, code))).toEqual([400, 'CODE_EXPIRED']);
    const mine = await getCode(anna);
    expect(errorOf(await post('/email-code/check', { email: anna.email, code: mine }))).toEqual([400, 'CODE_EXPIRED']);
    expect((await post('/email-code/check', { email: `reset:${anna.email}`, code: mine })).body.error.fields).toEqual({ email: 'INVALID' });
  });

  it('[030-AC4] the code works 10 minutes, five wrong ones end it, also at once', async () => {
    const late = await getCode(anna);
    await pass(anna.email, 10);
    expect(errorOf(await change(anna.email, late))).toEqual([400, 'CODE_EXPIRED']);

    const code = await getCode(anna);
    const answers = await Promise.all([...Array(5)].flatMap(() => [checkIt(anna.email, wrong()), change(anna.email, wrong())]));
    expect(answers.filter((res) => res.body.error.code === 'WRONG_CODE')).toHaveLength(4);
    expect(errorOf(await change(anna.email, code))).toEqual([400, 'CODE_EXPIRED']);
  });

  it('[030-AC3] two requests with one code at once: only one wins', async () => {
    const code = await getCode(anna);
    const answers = await Promise.all([change(anna.email, code, 'password-one'), change(anna.email, code, 'password-two')]);
    expect(answers.map((res) => res.status).sort()).toEqual([204, 400]);
  });

  it('[030-AC6] the change of the password in the settings and a ban stop the code', async () => {
    const code = await getCode(anna);
    await anna.post('/api/auth/password', { currentPassword: PASSWORD, newPassword: NEW }).expect(204);
    expect(errorOf(await change(anna.email, code, 'third-password'))).toEqual([400, 'CODE_EXPIRED']);

    const other = await getCode(anna);
    await db.user.update({ where: { id: anna.id }, data: { bannedAt: new Date() } });
    expect(errorOf(await change(anna.email, other, 'third-password'))).toEqual([400, 'CODE_EXPIRED']);
    await db.user.update({ where: { id: anna.id }, data: { bannedAt: null } });
    await login(anna, NEW).expect(200);
  });
});

describe('secrets and settings', () => {
  it('[026-AC7] the database keeps only the hash of the code', async () => {
    const code = await getCode(anna);
    const row = await db.emailCode.findFirstOrThrow();
    expect(row.codeHash).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/);
    expect(JSON.stringify([row.email, row.sentInHour, row.tries])).not.toContain(code);
  });

  it('[026-AC8] without the settings of the mail the function is off', async () => {
    const state = (to: typeof app) => request(to).get('/api/auth/reset').expect(200);
    expect((await state(app)).body).toEqual({ enabled: true });
    expect((await state(appWithoutMail)).body).toEqual({ enabled: false });
    await post('/reset', { email: anna.email, language: 'tg' }, appWithoutMail).expect(404);
  });
});
