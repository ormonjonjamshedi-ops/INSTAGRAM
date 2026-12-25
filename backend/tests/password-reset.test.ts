import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createMailer, type Mail } from '../src/core/mail.js';
import { addLine, removeLine } from '../src/modules/live/live.hub.js';
import { app as appWithoutMail, db, newUser, ORIGIN, PASSWORD, type TestUser } from './support/people.js';

const mails: Mail[] = [];
const send = vi.fn(async (mail: Mail) => void mails.push(mail));
const app = createApp(db, ORIGIN, send);
const MINUTE = 60 * 1000;
const NEW = 'second-password';

const post = (path: string, body: object, to = app) => request(to).post(path).set('Origin', ORIGIN).send(body);
const ask = (email: string, language = 'tg') => post('/api/auth/reset', { email, language });
const change = (token: string, newPassword = NEW) => post('/api/auth/reset/password', { token, newPassword });
const login = (user: TestUser, password: string) => post('/api/auth/login', { email: user.email, password });
const tokenOf = (mail?: Mail) => /\/reset-password#([\w-]+)/.exec(mail?.text ?? '')?.[1] ?? '';

/** Asks for a link and waits for the mail: it goes out after the answer. */
async function getToken(user: TestUser): Promise<string> {
  const before = mails.length;
  await ask(user.email).expect(204);
  await vi.waitFor(() => expect(mails.length).toBe(before + 1));
  return tokenOf(mails.at(-1));
}
/** Long enough for a mail that must not come. */
const pause = () => new Promise((resolve) => setTimeout(resolve, 150));

let anna: TestUser;
beforeEach(async () => {
  mails.length = 0;
  send.mockClear();
  await db.user.deleteMany();
  anna = await newUser('anna');
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the link', () => {
  it('[026-AC2] a mail with a link to our site goes to the email of the account', async () => {
    const res = await ask('  ANNA@example.com ').expect(204);
    expect(res.text).toBe('');
    await vi.waitFor(() => expect(mails).toHaveLength(1));
    expect(mails[0]!.to).toBe('anna@example.com');
    expect(mails[0]!.text).toContain(`${ORIGIN}/reset-password#`);
    expect(tokenOf(mails[0]).length).toBe(43);
  });

  it.each([['tg', 'Пароли нав'], ['ru', 'Новый пароль'], ['en', 'New password']])('[026-AC2] the mail is in %s', async (language, subject) => {
    await ask(anna.email, language).expect(204);
    await vi.waitFor(() => expect(mails[0]?.subject).toContain(subject));
  });

  it('[026-AC3] an unknown, a banned and a demo account get the same answer and no mail', async () => {
    const banned = await newUser('banned');
    await db.user.update({ where: { id: banned.id }, data: { bannedAt: new Date() } });
    const demo = await newUser('demo');
    await db.user.update({ where: { id: demo.id }, data: { email: 'demo@lahza.example' } });
    for (const email of ['nobody@example.com', banned.email, 'demo@lahza.example']) {
      const res = await ask(email).expect(204);
      expect(res.text).toBe('');
    }
    await pause();
    expect(mails).toEqual([]);
    expect(await db.passwordReset.count()).toBe(0);
  });

  it('[026-AC3] the answer does not wait for the mail and does not show its error', async () => {
    const shown = vi.spyOn(console, 'error').mockImplementation(() => {});
    send.mockRejectedValueOnce(new Error('secret anna@example.com'));
    await ask(anna.email).expect(204);
    await vi.waitFor(() => expect(shown).toHaveBeenCalled());
    expect(JSON.stringify(shown.mock.calls)).not.toMatch(/secret|anna@/);
  });

  it('[026-AC2] a text that is not an email is refused', async () => {
    const res = await ask('anna').expect(400);
    expect(res.body.error.fields).toEqual({ email: 'INVALID' });
  });

  it('[026-AC4] not more than three mails in an hour, also when they are asked at once', async () => {
    await Promise.all(Array.from({ length: 6 }, () => ask(anna.email).expect(204)));
    await vi.waitFor(() => expect(mails).toHaveLength(3));
    await pause();
    expect(mails).toHaveLength(3);
    await db.passwordReset.updateMany({ data: { createdAt: new Date(Date.now() - 61 * MINUTE) } });
    await getToken(anna);
    expect(await db.passwordReset.count()).toBe(1); // the old rows are gone
  });
});

describe('the new password', () => {
  it('[026-AC5] the new password works, the old one and all sessions do not', async () => {
    const terminate = vi.fn();
    const line = { send: vi.fn(), terminate };
    addLine(line, { userId: anna.id, tokenHash: 'x' });
    await change(await getToken(anna)).expect(204);
    removeLine(line);
    expect(terminate).toHaveBeenCalled();
    await anna.get('/api/me').expect(401);
    await login(anna, PASSWORD).expect(401);
    await login(anna, NEW).expect(200);
  });

  it('[026-AC5] a locked account is open again', async () => {
    await db.user.update({ where: { id: anna.id }, data: { failedLoginCount: 5, lockedUntil: new Date(Date.now() + 15 * MINUTE) } });
    await login(anna, PASSWORD).expect(423);
    await change(await getToken(anna)).expect(204);
    await login(anna, NEW).expect(200);
  });

  it('[026-AC5] a short password is refused and the link still works', async () => {
    const token = await getToken(anna);
    const res = await change(token, 'short').expect(400);
    expect(res.body.error.fields).toEqual({ newPassword: 'TOO_SHORT' });
    await change(token).expect(204);
  });

  it('[026-AC5] the password of another person does not change', async () => {
    const bobur = await newUser('bobur');
    await change(await getToken(anna)).expect(204);
    await login(bobur, PASSWORD).expect(200);
    await bobur.get('/api/me').expect(200);
  });

  const refused = async (token: string) => {
    const res = await change(token, 'third-password').expect(400);
    expect(res.body).toEqual({ error: { code: 'RESET_LINK_INVALID' } });
  };

  it('[026-AC6] a used, an old, a replaced and an invented link do not work', async () => {
    const used = await getToken(anna);
    await change(used).expect(204);
    await refused(used);

    const replaced = await getToken(anna);
    const late = await getToken(anna);
    await refused(replaced);
    await db.passwordReset.updateMany({ data: { expiresAt: new Date(Date.now() - 1) } });
    await refused(late);
    await refused('invented');
    await refused('');
    await login(anna, NEW).expect(200);
  });

  it('[026-AC6] the link lives 30 minutes', async () => {
    await getToken(anna);
    const { expiresAt } = await db.passwordReset.findFirstOrThrow();
    const left = expiresAt.getTime() - Date.now();
    expect(left).toBeGreaterThan(29 * MINUTE);
    expect(left).toBeLessThanOrEqual(30 * MINUTE);
  });

  it('[026-AC6] two requests with one link at once: only one wins', async () => {
    const token = await getToken(anna);
    const answers = await Promise.all([change(token, 'password-one'), change(token, 'password-two')]);
    expect(answers.map((res) => res.status).sort()).toEqual([204, 400]);
  });

  it('[026-AC6] the change of the password in the settings and a ban stop the link', async () => {
    const token = await getToken(anna);
    await anna.post('/api/auth/password', { currentPassword: PASSWORD, newPassword: NEW }).expect(204);
    await refused(token);

    const other = await getToken(anna);
    await db.user.update({ where: { id: anna.id }, data: { bannedAt: new Date() } });
    await refused(other);
  });
});

describe('secrets and settings', () => {
  it('[026-AC7] the database keeps only the hash of the link', async () => {
    const token = await getToken(anna);
    const row = await db.passwordReset.findFirstOrThrow();
    expect(JSON.stringify(row)).not.toContain(token);
    expect(row.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('[026-AC8] without the settings of the mail the function is off', async () => {
    const state = (to: typeof app) => request(to).get('/api/auth/reset').expect(200);
    expect((await state(app)).body).toEqual({ enabled: true });
    expect((await state(appWithoutMail)).body).toEqual({ enabled: false });
    await post('/api/auth/reset', { email: anna.email, language: 'tg' }, appWithoutMail).expect(404);
  });

  it('[026-AC8] a missing or a wrong setting switches the mail off and does not stop the server', () => {
    const shown = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(createMailer({})).toBeUndefined();
    expect(createMailer({ BREVO_API_KEY: '', MAIL_FROM: '' })).toBeUndefined();
    expect(shown).not.toHaveBeenCalled();
    expect(createMailer({ BREVO_API_KEY: 'secret-key' })).toBeUndefined();
    expect(createMailer({ BREVO_API_KEY: 'secret-key', MAIL_FROM: 'wrong' })).toBeUndefined();
    expect(shown.mock.calls).toEqual([['The mail is off. Check the settings BREVO_API_KEY and MAIL_FROM.'], ['The mail is off. Check the settings BREVO_API_KEY and MAIL_FROM.']]);
  });

  it('[026-AC2] [026-AC7] the mailer asks the service, its error has no secrets', async () => {
    const fetchIt = vi.fn(async (_url: string, _init: RequestInit) => new Response('{"messageId":"1"}', { status: 201 }));
    vi.stubGlobal('fetch', fetchIt);
    const mail = createMailer({ BREVO_API_KEY: 'secret-key', MAIL_FROM: 'team@example.com' })!;
    await mail({ to: 'anna@example.com', subject: 'S', text: 'T' });
    const [url, init] = fetchIt.mock.calls[0]!;
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(new Headers(init.headers).get('api-key')).toBe('secret-key');
    expect(JSON.parse(String(init.body))).toEqual({
      sender: { name: 'Lahza', email: 'team@example.com' }, to: [{ email: 'anna@example.com' }], subject: 'S', textContent: 'T' });

    fetchIt.mockResolvedValueOnce(new Response('secret-key anna@example.com', { status: 401 }));
    await expect(mail({ to: 'anna@example.com', subject: 'S', text: 'T' })).rejects.toThrow(/^MAIL_REFUSED_401$/);
  });
});
