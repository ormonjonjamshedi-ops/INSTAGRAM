// The forgotten password: the link on the login page, the page of the email and the page of the new password.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { address, openSite } from '../../test/open-site';

const done = () => new Response(null, { status: 204 });
let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer(null);
  server.answers['GET /auth/reset'] = () => Response.json({ enabled: true });
  server.answers['POST /auth/reset'] = done;
  server.answers['POST /auth/reset/password'] = done;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});
const type = async (label: string, text: string) => userEvent.type(await screen.findByLabelText(label), text);
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));
const forgot = 'Паролро фаромӯш кардед?';

describe('forgotten password', () => {
  it('[026-AC1] [026-AC2] login leads to the page of the email, and the mail is asked in the language of the site', async () => {
    openSite('/login');
    await userEvent.click(await screen.findByRole('link', { name: forgot }));
    expect(address()).toBe('/forgot-password');
    await type('Email', 'anna@example.com');
    expect(screen.queryByLabelText('Парол')).toBeNull();
    await press('Фиристодани линк');
    expect((await screen.findByRole('status')).textContent).toContain('Агар бо ин email аккаунт бошад');
    expect(server.sent).toEqual([{ what: 'POST /auth/reset', body: { email: 'anna@example.com', language: 'tg' } }]);
    expect(screen.getByRole('link', { name: 'Ба саҳифаи даромадан' }).getAttribute('href')).toBe('/login');
  });

  it('[026-AC2] a wrong email is explained next to the field', async () => {
    server.answers['POST /auth/reset'] = () => refuse(400, 'VALIDATION_ERROR', { email: 'INVALID' });
    openSite('/forgot-password');
    await type('Email', 'anna');
    await press('Фиристодани линк');
    expect(await screen.findByText('Шакли email нодуруст аст')).toBeDefined();
    expect(screen.queryByRole('status')).toBeNull();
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

  it('[026-AC5] the page of the link sends the token with the new password and leads to login', async () => {
    openSite('/reset-password#secret_token-1');
    await type('Пароли нав', 'second-password');
    await press('Гузоштани парол');
    expect((await screen.findByRole('status')).textContent).toContain('Пароли нав гузошта шуд');
    expect(server.sent).toEqual([{ what: 'POST /auth/reset/password', body: { token: 'secret_token-1', newPassword: 'second-password' } }]);
    await userEvent.click(screen.getByRole('link', { name: 'Ба саҳифаи даромадан' }));
    await waitFor(() => expect(address()).toBe('/login'));
  });

  it('[026-AC5] a short password is explained next to the field', async () => {
    server.answers['POST /auth/reset/password'] = () => refuse(400, 'VALIDATION_ERROR', { newPassword: 'TOO_SHORT' });
    openSite('/reset-password#token');
    await type('Пароли нав', 'short');
    await press('Гузоштани парол');
    expect(await screen.findByText('Ақаллан 8 аломат')).toBeDefined();
  });

  it('[026-AC6] an old link is explained and a new one can be asked', async () => {
    server.answers['POST /auth/reset/password'] = () => refuse(400, 'RESET_LINK_INVALID');
    openSite('/reset-password');
    await type('Пароли нав', 'second-password');
    await press('Гузоштани парол');
    expect((await screen.findByRole('alert')).textContent).toContain('Линк кӯҳна шудааст ё аллакай истифода шудааст');
    await userEvent.click(screen.getByRole('link', { name: 'Гирифтани линки нав' }));
    await waitFor(() => expect(address()).toBe('/forgot-password'));
  });

  it.each([['ru', 'Забыли пароль?', 'Отправить ссылку', 'Сохранить пароль'], ['en', 'Forgot password?', 'Send the link', 'Save the password']])(
    '[026-AC9] both pages in %s', async (language, link, sendButton, saveButton) => {
      localStorage.setItem('lahza.lang', language);
      openSite('/login');
      await userEvent.click(await screen.findByRole('link', { name: link }));
      expect(await screen.findByRole('button', { name: sendButton })).toBeDefined();
      cleanup();
      openSite('/reset-password#token');
      expect(await screen.findByRole('button', { name: saveButton })).toBeDefined();
    });
});
