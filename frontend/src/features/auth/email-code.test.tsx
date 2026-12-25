import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { openSite } from '../../test/open-site';

let server: ReturnType<typeof startFakeServer>;

beforeEach(() => {
  server = startFakeServer(null);
  server.answers['GET /auth/options'] = () => Response.json({ emailCode: true });
  server.answers['POST /auth/email-code'] = () => Response.json({ waitSec: 60 });
  server.answers['POST /auth/email-code/check'] = () => new Response(null, { status: 204 });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
});

const type = async (label: string, text: string) => userEvent.type(await screen.findByLabelText(label), text);
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));
const alert = async () => (await screen.findByRole('alert')).textContent;
const valueOf = (label: string) => screen.getByLabelText<HTMLInputElement>(label).value;

async function toCode() {
  openSite('/register');
  await type('Email', 'anna@example.com');
  await press('Фиристодани рамз');
  await screen.findByLabelText('Рамз аз мактуб');
}
async function toPerson() {
  await toCode();
  await type('Рамз аз мактуб', '012345');
  await press('Давом');
  await screen.findByLabelText('Номи пурра');
}

describe('registration with a code from the email', () => {
  it('[027-AC1] first only the email, then the code', async () => {
    openSite('/register');
    await screen.findByLabelText('Email');
    expect(screen.queryByLabelText('Парол')).toBeNull();
    await type('Email', 'anna@example.com');
    await press('Фиристодани рамз');
    const field = await screen.findByLabelText('Рамз аз мактуб');
    expect(server.sent).toEqual([{ what: 'POST /auth/email-code', body: { email: 'anna@example.com', language: 'tg' } }]);
    expect(screen.getByText(/ба anna@example.com фиристодем/)).toBeDefined();
    expect(field.getAttribute('autocomplete')).toBe('one-time-code');
    expect(field.getAttribute('inputmode')).toBe('numeric');
    expect(document.activeElement).toBe(field);
  });

  it('[027-AC2] [027-AC3] the right code opens the last step, and the account is made with this code', async () => {
    await toPerson();
    expect(server.sent[1]).toEqual({ what: 'POST /auth/email-code/check', body: { email: 'anna@example.com', code: '012345' } });
    expect(valueOf('Email')).toBe('anna@example.com');
    expect(screen.getByLabelText<HTMLInputElement>('Email').readOnly).toBe(true);
    await type('Номи пурра', 'Anna');
    await type('Username', 'anna');
    await type('Телефон', '+992901234567');
    await type('Парол', 'my-own-password');
    await press('Сохтани аккаунт');
    expect(await screen.findByRole('heading', { name: 'Сурати профил' })).toBeDefined();
    expect(server.sent[2]).toEqual({
      what: 'POST /auth/register',
      body: { email: 'anna@example.com', code: '012345', fullName: 'Anna', username: 'anna', phone: '+992901234567', password: 'my-own-password' },
    });
  });

  it.each([
    ['WRONG_CODE', 'Рамз нодуруст аст'],
    ['CODE_EXPIRED', 'Ин рамз дигар кор намекунад. Рамзи нав гиред.'],
  ])('[027-AC4] [027-AC5] %s stays on the step of the code', async (code, text) => {
    server.answers['POST /auth/email-code/check'] = () => refuse(400, code);
    await toCode();
    await type('Рамз аз мактуб', '012345');
    await press('Давом');
    expect(await alert()).toBe(text);
    expect(screen.queryByLabelText('Парол')).toBeNull();
  });

  it('[027-AC5] a code that died in the last step is explained, and the way back is open', async () => {
    await toPerson();
    server.answers['POST /auth/register'] = () => refuse(400, 'CODE_EXPIRED');
    await press('Сохтани аккаунт');
    expect(await alert()).toBe('Ин рамз дигар кор намекунад. Рамзи нав гиред.');
    await press('Email-и дигар');
    expect(await screen.findByRole('button', { name: 'Фиристодани рамз' })).toBeDefined();
    expect(valueOf('Email')).toBe('anna@example.com');
  });

  it('[027-AC7] the button shows the time and then sends again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await toCode();
    const waiting = screen.getByRole<HTMLButtonElement>('button', { name: /Аз нав фиристодан: (1:00|0:5\d)/ });
    expect(waiting.disabled).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(61_000));
    await press('Аз нав фиристодан');
    await waitFor(() => expect(server.sent.filter(({ what }) => what === 'POST /auth/email-code')).toHaveLength(2));
    expect(await screen.findByRole('button', { name: /Аз нав фиристодан: / })).toBeDefined();
  });

  it('[027-AC7] a letter that went out a moment ago opens the step of the code with the time that is left', async () => {
    server.answers['POST /auth/email-code'] = () => refuse(429, 'TOO_SOON', { waitSec: '1800' });
    await toCode();
    expect(screen.getByRole('button', { name: /Аз нав фиристодан: (30:00|29:5\d)/ })).toBeDefined();
  });

  it('[027-AC8] a taken email is explained in the first step', async () => {
    server.answers['POST /auth/email-code'] = () => refuse(409, 'CONFLICT', { email: 'EMAIL_TAKEN' });
    openSite('/register');
    await type('Email', 'anna@example.com');
    await press('Фиристодани рамз');
    expect(await screen.findByText('Ин email банд аст')).toBeDefined();
    expect(screen.queryByLabelText('Рамз аз мактуб')).toBeNull();
  });

  it.each([
    [() => refuse(502, 'MAIL_FAILED'), 'Мактуб фиристода нашуд. Аз нав кӯшиш кунед.'],
    [noNetwork, 'Сервер ҷавоб намедиҳад. Аз нав кӯшиш кунед.'],
  ])('[027-AC9] a failure keeps the email and the next try works', async (failure, text) => {
    server.answers['POST /auth/email-code'] = failure;
    openSite('/register');
    await type('Email', 'anna@example.com');
    await press('Фиристодани рамз');
    expect(await alert()).toBe(text);
    expect(valueOf('Email')).toBe('anna@example.com');
    server.answers['POST /auth/email-code'] = () => Response.json({ waitSec: 60 });
    await press('Фиристодани рамз');
    expect(await screen.findByLabelText('Рамз аз мактуб')).toBeDefined();
  });

  it.each([
    ['the mail is off', () => Response.json({ emailCode: false })],
    ['the server is older than the site', () => refuse(404, 'NOT_FOUND')],
  ])('[027-AC10] one form without a code when %s', async (_name, answer) => {
    server.answers['GET /auth/options'] = answer;
    openSite('/register');
    for (const label of ['Номи пурра', 'Username', 'Телефон', 'Email', 'Парол']) expect(await screen.findByLabelText(label)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Сохтани аккаунт' })).toBeDefined();
  });

  it('[027-AC13] the step stays when the language changes, and the next letter is in this language', async () => {
    await toCode();
    await press('Русский');
    expect(screen.getByLabelText('Код из письма')).toBeDefined();
    await press('English');
    expect(screen.getByLabelText('Code from the letter')).toBeDefined();
    await press('Another email');
    await press('Send code');
    await screen.findByLabelText('Code from the letter');
    expect(server.sent.at(-1)!.body).toEqual({ email: 'anna@example.com', language: 'en' });
  });
});
