// The forgotten password: the link on the login page, then the email, the code and the new password.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { address, openSite } from '../../test/open-site';

const done = () => new Response(null, { status: 204 });
let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer(null);
  server.answers['GET /auth/reset'] = () => Response.json({ enabled: true });
  server.answers['POST /auth/reset'] = () => Response.json({ waitSec: 60 });
  server.answers['POST /auth/reset/check'] = done;
  server.answers['POST /auth/reset/password'] = done;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});
const type = async (label: string, text: string) => userEvent.type(await screen.findByLabelText(label), text);
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));
const alert = async () => (await screen.findByRole('alert')).textContent;
const forgot = 'Паролро фаромӯш кардед?';

async function toCode() {
  openSite('/forgot-password');
  await type('Email', 'anna@example.com');
  await press('Фиристодани рамз');
  await screen.findByLabelText('Рамз аз мактуб');
}
async function toPassword() {
  await toCode();
  await type('Рамз аз мактуб', '012345');
  await press('Давом');
  await screen.findByLabelText('Пароли нав');
}

describe('forgotten password', () => {
  it('[026-AC1] [030-AC1] login leads to the email, and then to the step of the code', async () => {
    openSite('/login');
    await userEvent.click(await screen.findByRole('link', { name: forgot }));
    expect(address()).toBe('/forgot-password');
    await type('Email', 'anna@example.com');
    expect(screen.queryByLabelText('Рамз аз мактуб')).toBeNull();
    expect(screen.queryByLabelText('Пароли нав')).toBeNull();
    await press('Фиристодани рамз');
    expect(await screen.findByLabelText('Рамз аз мактуб')).toBeDefined();
    expect(screen.getByText(/Агар бо email-и anna@example.com аккаунт бошад/)).toBeDefined();
    expect(server.sent).toEqual([{ what: 'POST /auth/reset', body: { email: 'anna@example.com', language: 'tg' } }]);
  });

  it('[030-AC1] a wrong email is explained next to the field', async () => {
    server.answers['POST /auth/reset'] = () => refuse(400, 'VALIDATION_ERROR', { email: 'INVALID' });
    openSite('/forgot-password');
    await type('Email', 'anna');
    await press('Фиристодани рамз');
    expect(await screen.findByText('Шакли email нодуруст аст')).toBeDefined();
    expect(screen.queryByLabelText('Рамз аз мактуб')).toBeNull();
  });

  it('[030-AC2] [030-AC3] the right code opens the new password, and it is saved with this code', async () => {
    await toPassword();
    expect(server.sent[1]).toEqual({ what: 'POST /auth/reset/check', body: { email: 'anna@example.com', code: '012345' } });
    await type('Пароли нав', 'second-password');
    await press('Гузоштани парол');
    expect((await screen.findByRole('status')).textContent).toContain('Пароли нав гузошта шуд');
    expect(server.sent[2]).toEqual({ what: 'POST /auth/reset/password', body: { email: 'anna@example.com', code: '012345', newPassword: 'second-password' } });
    await userEvent.click(screen.getByRole('link', { name: 'Ба саҳифаи даромадан' }));
    await waitFor(() => expect(address()).toBe('/login'));
  });

  it.each([['WRONG_CODE', 'Рамз нодуруст аст'], ['CODE_EXPIRED', 'Ин рамз дигар кор намекунад. Рамзи нав гиред.']])(
    '[030-AC2] [030-AC4] %s stays on the step of the code', async (code, text) => {
      server.answers['POST /auth/reset/check'] = () => refuse(400, code);
      await toCode();
      await type('Рамз аз мактуб', '000000');
      await press('Давом');
      expect(await alert()).toBe(text);
      expect(screen.queryByLabelText('Пароли нав')).toBeNull();
    });

  it('[030-AC3] a short password is explained next to the field', async () => {
    await toPassword();
    server.answers['POST /auth/reset/password'] = () => refuse(400, 'VALIDATION_ERROR', { newPassword: 'TOO_SHORT' });
    await type('Пароли нав', 'short');
    await press('Гузоштани парол');
    expect(await screen.findByText('Ақаллан 8 аломат')).toBeDefined();
  });

  it('[030-AC4] a code that died in the last step leads back to the email', async () => {
    await toPassword();
    server.answers['POST /auth/reset/password'] = () => refuse(400, 'CODE_EXPIRED');
    await type('Пароли нав', 'second-password');
    await press('Гузоштани парол');
    expect(await alert()).toBe('Ин рамз дигар кор намекунад. Рамзи нав гиред.');
    await press('Email-и дигар');
    expect((await screen.findByLabelText<HTMLInputElement>('Email')).value).toBe('anna@example.com');
  });

  it('[030-AC4] a new code can be asked after the time in the button', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await toCode();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: /Аз нав фиристодан: / }).disabled).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(61_000));
    await press('Аз нав фиристодан');
    await waitFor(() => expect(server.sent.filter(({ what }) => what === 'POST /auth/reset')).toHaveLength(2));
  });

  it.each([
    ['is off', () => Response.json({ enabled: false })],
    ['does not answer', noNetwork],
    ['is old', () => refuse(404, 'NOT_FOUND')],
  ])('[026-AC8] there is no link when the mail %s', async (_name, answer) => {
    server.answers['GET /auth/reset'] = answer;
    openSite('/login');
    await screen.findByRole('button', { name: 'Даромадан' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('link', { name: forgot })).toBeNull();
  });

  it.each([['ru', 'Забыли пароль?', 'Отправить код', 'Код из письма', 'Продолжить', 'Сохранить пароль'],
    ['en', 'Forgot password?', 'Send code', 'Code from the letter', 'Continue', 'Save the password']])(
    '[026-AC9] all steps in %s', async (language, link, sendButton, code, next, save) => {
      localStorage.setItem('lahza.lang', language);
      openSite('/login');
      await userEvent.click(await screen.findByRole('link', { name: link }));
      await type('Email', 'anna@example.com');
      await press(sendButton);
      await type(code, '012345');
      await press(next);
      expect(await screen.findByRole('button', { name: save })).toBeDefined();
    });
});
