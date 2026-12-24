import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { address, openSite } from '../../test/open-site';

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));
async function send() {
  openSite('/settings/account');
  await press('Нест кардани аккаунт');
  await userEvent.type(screen.getByLabelText('Парол'), 'first-password');
  await press('Абадан нест кардан');
}

it('[003-AC26] first the warning is shown, nothing is sent yet', async () => {
  openSite('/settings/account');
  await screen.findByRole('button', { name: 'Нест кардани аккаунт' });
  expect(screen.queryByLabelText('Парол')).toBeNull();
  await press('Нест кардани аккаунт');
  const warning = screen.getByText(/баргардондан мумкин нест/).textContent;
  for (const word of ['сурат', 'пост', 'коммент', 'like', 'репост', 'захира', 'обуна', 'ҷавобҳои дигарон']) expect(warning).toContain(word);
  expect(server.sent).toEqual([]);
  await press('Бекор кардан');
  expect(screen.queryByLabelText('Парол')).toBeNull();
});

it('[003-AC24] the right password deletes the account and opens the login page', async () => {
  await send();
  await waitFor(() => expect(address()).toBe('/login'));
  expect(server.sent).toEqual([{ what: 'DELETE /me', body: { password: 'first-password' } }]);
});

it('[003-AC25] a wrong password is shown next to the field', async () => {
  server.answers['DELETE /me'] = () => refuse(400, 'VALIDATION_ERROR', { password: 'WRONG_PASSWORD' });
  await send();
  expect(await screen.findByText('Парол нодуруст аст')).toBeDefined();
  expect(address()).toBe('/settings/account');
});

it('[003-AC28] no connection: an error, the user is still here', async () => {
  server.answers['DELETE /me'] = noNetwork;
  await send();
  expect((await screen.findByRole('alert')).textContent).toBe('Сервер ҷавоб намедиҳад. Аз нав кӯшиш кунед.');
  expect(screen.getByLabelText<HTMLInputElement>('Парол').value).toBe('first-password');
  expect(address()).toBe('/settings/account');
});
