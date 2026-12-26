import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { anna, noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { address, openSite } from '../../test/open-site';
import type { ReportView } from './api';

let server: ReturnType<typeof startFakeServer>;
let reports: ReportView[];
const bobur = { id: '2', username: 'bobur', fullName: 'Bobur Aliev', avatarUrl: null, isBanned: false, isAdmin: false };
const post = {
  id: '7', author: bobur, caption: 'bad post', hashtags: [], media: [{ id: 'a', kind: 'IMAGE' as const, url: '/api/media/a', width: 100, height: 80 }],
  createdAt: '2026-12-24T10:00:00.000Z', editedAt: null, counts: { likes: 0, comments: 0, reposts: 0 },
  viewer: { liked: false, saved: false, reposted: false, canRepost: true, isOwner: false },
};
const reportOf = (id: string, changes: Partial<ReportView> = {}): ReportView => ({
  id, kind: 'POST', reason: 'SPAM', status: 'NEW', createdAt: '2026-12-24T10:00:00.000Z', accused: bobur, post, comment: null, ...changes,
});
const noContent = () => new Response(null, { status: 204 });

beforeEach(() => {
  server = startFakeServer({ ...anna, isAdmin: true });
  reports = [reportOf('r1')];
  server.answers['GET /admin/reports?box=new&limit=10'] = () => Response.json({ items: reports, nextCursor: null });
  server.answers['GET /admin/reports?box=closed&limit=10'] = () => Response.json({ items: [], nextCursor: null });
  server.answers['GET /admin/banned'] = () => Response.json({ items: [], nextCursor: null });
  for (const what of ['delete', 'reject', 'ban']) {
    server.answers[`POST /admin/reports/r1/${what}`] = () => { reports = []; return noContent(); };
  }
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});
async function openPage(path = '/admin/reports') {
  openSite(path);
  await screen.findByRole('navigation');
}
const main = () => within(screen.getByRole('main'));
const press = async (name: string) => userEvent.click(await main().findByRole('button', { name }));
const inWindow = async (name: string) => userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }));
const sent = () => server.sent.map((request) => request.what);

it('[017-AC24] a usual person has no link and no page, and nothing is asked', async () => {
  cleanup();
  vi.unstubAllGlobals();
  server = startFakeServer();
  const asked = vi.fn(noContent);
  server.answers['GET /admin/reports'] = asked;
  await openPage();
  expect(await main().findByText('Саҳифа дастрас нест')).toBeDefined();
  await userEvent.click(screen.getByRole('button', { name: 'Бештар' }));
  expect(screen.getByRole('link', { name: 'Блокшудагон' })).toBeDefined();
  expect(screen.queryByRole('link', { name: 'Шикоятҳо' })).toBeNull();
  expect(asked).not.toHaveBeenCalled();
});

it('[017-AC17] the admin opens the reports from "More" and sees the thing, the owner and the reason', async () => {
  reports = [reportOf('r1'), reportOf('r2', { kind: 'COMMENT', reason: 'ABUSE', post: null, comment: { id: 'c', text: 'bad comment', photo: { url: '/api/media/c', width: 100, height: 80 } } }), reportOf('r3', { kind: 'USER', post: null })];
  await openPage('/');
  await userEvent.click(screen.getByRole('button', { name: 'Бештар' }));
  await userEvent.click(screen.getByRole('link', { name: 'Шикоятҳо' }));
  expect(address()).toBe('/admin/reports');
  await main().findByText('bad post');
  const [first, second, third] = main().getAllByRole('article').map((article) => within(article));
  expect(first!.getByText('Спам')).toBeDefined();
  expect(first!.getByRole('link', { name: /bobur/ }).getAttribute('href')).toBe('/u/bobur');
  expect(second!.getByText('bad comment')).toBeDefined();
  expect(second!.getByRole('img', { name: 'Сурати bobur' }).getAttribute('src')).toBe('/api/media/c'); // [009-AC24]
  expect(second!.getByText('Таҳқир')).toBeDefined();
  expect(third!.queryByRole('button', { name: 'Нест кардан' })).toBeNull(); // an account is only banned
  expect(third!.getByRole('button', { name: 'Аккаунтро манъ кардан' })).toBeDefined();
});

it('[017-AC17] closed reports are in their own tab, without buttons', async () => {
  server.answers['GET /admin/reports?box=closed&limit=10'] = () => Response.json({ items: [reportOf('r9', { status: 'RESOLVED', post: null, accused: { ...bobur, isBanned: true } })], nextCursor: null });
  await openPage();
  await userEvent.click(await main().findByRole('tab', { name: 'Баррасишуда' }));
  const card = within(await main().findByRole('article'));
  expect(card.getByText('Ҳалшуда')).toBeDefined();
  expect(card.getByText('Аккаунт манъ аст')).toBeDefined();
  expect(card.getByText('Инро аллакай нест кардаанд.')).toBeDefined();
  expect(card.queryAllByRole('button')).toEqual([]);
});

it('[017-AC19] deleting asks first, then the report leaves the list', async () => {
  await openPage();
  await press('Нест кардан');
  expect(screen.getByRole('dialog', { name: 'Инро нест мекунед?' })).toBeDefined();
  await inWindow('Бекор кардан');
  expect(sent()).toEqual([]);
  await press('Нест кардан');
  await inWindow('Нест кардан');
  expect(await main().findByText('Шикояти нав нест')).toBeDefined();
  expect(sent()).toEqual(['POST /admin/reports/r1/delete']);
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('[017-AC20] rejecting needs one press', async () => {
  await openPage();
  await press('Рад кардан');
  expect(await main().findByText('Шикояти нав нест')).toBeDefined();
  expect(sent()).toEqual(['POST /admin/reports/r1/reject']);
});

it('[017-AC21] banning asks first; without an answer the window stays and says so', async () => {
  server.answers['POST /admin/reports/r1/ban'] = noNetwork;
  await openPage();
  await press('Аккаунтро манъ кардан');
  expect(screen.getByRole('dialog', { name: 'bobur-ро манъ мекунед?' })).toBeDefined();
  await inWindow('Аккаунтро манъ кардан');
  expect((await within(screen.getByRole('dialog')).findByRole('alert')).textContent).toBe('Нашуд. Аз нав кӯшиш кунед.');
  server.answers['POST /admin/reports/r1/ban'] = () => { reports = []; return noContent(); };
  await inWindow('Аккаунтро манъ кардан');
  expect(await main().findByText('Шикояти нав нест')).toBeDefined();
});

it('[017-AC25] an admin and a banned person have no "ban"', async () => {
  reports = [reportOf('r1', { accused: { ...bobur, isAdmin: true } }), reportOf('r2', { accused: { ...bobur, isBanned: true } })];
  await openPage();
  await main().findAllByText('bad post');
  expect(main().queryByRole('button', { name: 'Аккаунтро манъ кардан' })).toBeNull();
});

it.each([[409, 'ALREADY_CLOSED', 'Ин шикоятро аллакай баррасӣ кардаанд.'], [404, 'NOT_FOUND', 'Инро аллакай нест кардаанд. Чизе тағйир наёфт.']])(
  '[017-AC26] %i is explained and the list is asked again', async (status, code, text) => {
    server.answers['POST /admin/reports/r1/delete'] = () => { reports = []; return refuse(status, code); };
    await openPage();
    await press('Нест кардан');
    await inWindow('Нест кардан');
    expect((await main().findByRole('alert')).textContent).toBe(text);
    expect(await main().findByText('Шикояти нав нест')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

it('[017-AC23] the ban is lifted from the list of banned people', async () => {
  let people = [{ id: '2', username: 'bobur', fullName: 'Bobur Aliev', avatarUrl: null }];
  server.answers['GET /admin/banned'] = () => Response.json({ items: people, nextCursor: null });
  server.answers['DELETE /admin/banned/2'] = () => { people = []; return noContent(); };
  await openPage();
  await userEvent.click(await main().findByRole('link', { name: 'Манъшудагон' }));
  await press('Бекор кардани манъ: bobur');
  expect(await main().findByText('Касе манъ нашудааст')).toBeDefined();
});

it('[017-AC27] the reports: waiting, error with "again", empty', async () => {
  let answer: (response: Response) => void = () => {};
  const NEW = 'GET /admin/reports?box=new&limit=10';
  server.answers[NEW] = () => new Promise((resolve) => { answer = resolve; });
  await openPage();
  expect(await main().findByText('Шикоятҳо бор мешаванд')).toBeDefined();
  await waitFor(() => answer(refuse(500, 'INTERNAL_ERROR')));
  expect(await main().findByText('Шикоятҳо бор нашуданд')).toBeDefined();
  server.answers[NEW] = () => Response.json({ items: [], nextCursor: null });
  await press('Аз нав');
  expect(await main().findByText('Шикояти нав нест')).toBeDefined();
});
