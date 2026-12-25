import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { anna, noNetwork, profileOf, startFakeServer } from '../../test/fake-server';
import { openSite } from '../../test/open-site';

let server: ReturnType<typeof startFakeServer>;
let isBlocked = false;
beforeEach(() => {
  server = startFakeServer();
  isBlocked = false;
  const bobur = profileOf(anna, { id: '2', username: 'bobur', fullName: 'Bobur Aliev', isMe: false });
  server.answers['GET /users/bobur'] = () => Response.json({ profile: { ...bobur, isBlocked, canViewContent: !isBlocked } });
  server.answers['PUT /users/2/block'] = () => { isBlocked = true; return new Response(null, { status: 204 }); };
  server.answers['DELETE /users/2/block'] = () => { isBlocked = false; return new Response(null, { status: 204 }); };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});
/** Opens a page and waits until the site knows the user. */
async function openPage(path: string) {
  openSite(path);
  await screen.findByRole('navigation');
}
const main = () => within(screen.getByRole('main'));
const press = async (name: string) => userEvent.click(await main().findByRole('button', { name }));
const sent = () => server.sent.map((request) => request.what);
const card = (id: string, username: string) => ({ id, username, fullName: username, avatarUrl: null });

async function openQuestion() {
  await openPage('/u/bobur');
  await press('Амалҳо');
  await press('Блок кардан');
  return within(screen.getByRole('dialog', { name: 'bobur-ро блок мекунед?' }));
}

it('[017-AC1] a block is asked about first, "cancel" sends nothing', async () => {
  const question = await openQuestion();
  expect(sent()).toEqual([]);
  await userEvent.click(question.getByRole('button', { name: 'Бекор кардан' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(sent()).toEqual([]);
});

it('[017-AC1] [017-AC3] [017-AC10] a blocked profile has only the names and "unblock", and comes back', async () => {
  const question = await openQuestion();
  await userEvent.click(question.getByRole('button', { name: 'Блок кардан' }));
  expect(await main().findByText('Шумо ин корбарро блок кардаед')).toBeDefined();
  expect(sent()).toEqual(['PUT /users/2/block']);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(main().getByText('Bobur Aliev')).toBeDefined();
  expect(main().queryAllByRole('tab')).toEqual([]);
  expect(main().queryByText('обуначӣ')).toBeNull();
  expect(main().getAllByRole('button')).toHaveLength(1);

  await press('Аз блок баровардан: bobur');
  expect(await main().findByRole('button', { name: 'Обуна шудан: bobur' })).toBeDefined();
});

it('[017-AC1] a failed block says so and changes nothing', async () => {
  server.answers['PUT /users/2/block'] = noNetwork;
  const question = await openQuestion();
  await userEvent.click(question.getByRole('button', { name: 'Блок кардан' }));
  expect((await question.findByRole('alert')).textContent).toBe('Нашуд. Аз нав кӯшиш кунед.');
});

it('[017-AC1] my own profile has no such menu', async () => {
  await openPage('/u/anna');
  await screen.findByRole('heading', { name: 'anna' });
  expect(main().queryByRole('button', { name: 'Амалҳо' })).toBeNull();
});

it('[017-AC11] [017-AC10] the list opens from "More", and a person leaves it', async () => {
  let people = [card('2', 'bobur'), card('3', 'karim')];
  server.answers['GET /me/blocked'] = () => Response.json({ items: people, nextCursor: null });
  server.answers['DELETE /users/2/block'] = () => { people = people.slice(1); return new Response(null, { status: 204 }); };
  await openPage('/');
  await userEvent.click(await screen.findByRole('button', { name: 'Бештар' }));
  await userEvent.click(screen.getByRole('link', { name: 'Блокшудагон' }));
  expect(await main().findByRole('heading', { name: 'Блокшудагон' })).toBeDefined();
  await press('Аз блок баровардан: bobur');
  await waitFor(() => expect(main().queryByText('bobur')).toBeNull());
  expect(main().getAllByText('karim').length).toBeGreaterThan(0);
});

it('[017-AC27] the list of blocked people: waiting, error with "again", empty', async () => {
  let answer: (response: Response) => void = () => {};
  server.answers['GET /me/blocked'] = () => new Promise((resolve) => { answer = resolve; });
  await openPage('/settings/blocked');
  expect(await main().findByRole('status')).toBeDefined();
  await waitFor(() => answer(Response.json({ error: { code: 'INTERNAL_ERROR' } }, { status: 500 })));
  expect(await main().findByRole('alert')).toBeDefined();
  delete server.answers['GET /me/blocked'];
  await press('Аз нав');
  expect(await main().findByText('Шумо касеро блок накардаед')).toBeDefined();
});
