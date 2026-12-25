import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { anna, noNetwork, profileOf, refuse, startFakeServer } from '../../test/fake-server';
import { openSite } from '../../test/open-site';
import type { PostView } from '../post/api';

let server: ReturnType<typeof startFakeServer>;
const bobur = { id: '2', username: 'bobur', fullName: 'Bobur Aliev', avatarUrl: null };
const postOf = (isOwner: boolean, kind: 'IMAGE' | 'VIDEO' = 'IMAGE'): PostView => ({
  id: '7', author: bobur, caption: 'the post', hashtags: [], media: [{ id: 'a', kind, url: '/api/media/a', width: 100, height: 80 }],
  createdAt: '2026-12-24T10:00:00.000Z', editedAt: null, counts: { likes: 0, comments: 2, reposts: 0 },
  viewer: { liked: false, saved: false, reposted: false, canRepost: true, isOwner },
});
const commentOf = (id: string, author: typeof bobur) => ({
  id, parentId: null, author, text: `text ${id}`, photo: null, createdAt: '2026-12-24T10:00:00.000Z',
  counts: { likes: 0, replies: 0 }, viewer: { liked: false, canDelete: author.id === anna.id },
});
beforeEach(() => {
  server = startFakeServer();
  server.answers['GET /posts/7'] = () => Response.json({ post: postOf(false) });
  server.answers['POST /reports'] = () => new Response(null, { status: 204 });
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
const window_ = () => within(screen.getByRole('dialog', { name: 'Шикоят' }));

async function reportAs(reason: string) {
  await userEvent.click(window_().getByRole('button', { name: reason }));
  expect(await window_().findByText('Раҳмат, ки хабар додед')).toBeDefined();
  await userEvent.click(window_().getByRole('button', { name: 'Тайёр' }));
  expect(screen.queryByRole('dialog', { name: 'Шикоят' })).toBeNull();
}

it('[017-AC13] a post: four reasons, then "thank you"', async () => {
  await openPage('/p/7');
  await userEvent.click(await main().findByRole('button', { name: 'Амалҳо' }));
  await userEvent.click(main().getByRole('button', { name: 'Шикоят' }));
  for (const name of ['Спам', 'Таҳқир', 'Мӯҳтавои номуносиб', 'Сабаби дигар']) expect(window_().getByRole('button', { name })).toBeDefined();
  expect(server.sent).toEqual([]);
  await reportAs('Спам');
  expect(server.sent).toEqual([{ what: 'POST /reports', body: { kind: 'POST', id: '7', reason: 'SPAM' } }]);
});

it('[017-AC13] a profile and a comment of another person', async () => {
  server.answers['GET /users/bobur'] = () => Response.json({ profile: profileOf(anna, { ...bobur, isMe: false }) });
  await openPage('/u/bobur');
  await userEvent.click(await main().findByRole('button', { name: 'Амалҳо' }));
  await userEvent.click(main().getByRole('button', { name: 'Шикоят' }));
  await reportAs('Таҳқир');
  cleanup();

  server.answers['GET /posts/7/comments'] = () => Response.json({ items: [commentOf('c1', bobur), commentOf('c2', { ...bobur, id: anna.id, username: 'anna' })], nextCursor: null, canReact: true });
  await openPage('/p/7');
  const row = (id: string) => within(main().getByText(`text ${id}`).closest('article')!);
  await main().findByText('text c1');
  await userEvent.click(row('c1').getByRole('button', { name: 'Амалҳо' }));
  expect(row('c1').queryByRole('button', { name: 'Нест кардан' })).toBeNull();
  await userEvent.click(row('c1').getByRole('button', { name: 'Шикоят' }));
  await reportAs('Сабаби дигар');
  expect(server.sent.map((request) => request.body)).toEqual([{ kind: 'USER', id: '2', reason: 'ABUSE' }, { kind: 'COMMENT', id: 'c1', reason: 'OTHER' }]);

  await userEvent.click(row('c2').getByRole('button', { name: 'Амалҳо' }));
  expect(row('c2').queryByRole('button', { name: 'Шикоят' })).toBeNull(); // my own one
});

it('[017-AC13] a reel, from its menu', async () => {
  const reel = { post: postOf(false, 'VIDEO'), followState: 'none', likedBy: [] };
  server.answers['GET /reels'] = () => Response.json({ items: [reel], nextCursor: null });
  await openPage('/reels');
  await userEvent.click(await main().findByRole('button', { name: 'Бештар' }));
  await userEvent.click(main().getByRole('button', { name: 'Шикоят' }));
  await reportAs('Мӯҳтавои номуносиб');
  expect(server.sent.at(-1)!.body).toEqual({ kind: 'POST', id: '7', reason: 'INAPPROPRIATE' });
});

it('[017-AC13] my own post has no "report"', async () => {
  server.answers['GET /posts/7'] = () => Response.json({ post: postOf(true) });
  await openPage('/p/7');
  await main().findByText('the post');
  expect(main().queryByRole('button', { name: 'Амалҳо' })).toBeNull();
});

it('[017-AC13] an error is explained and the reason can be pressed again', async () => {
  server.answers['POST /reports'] = noNetwork;
  await openPage('/p/7');
  await userEvent.click(await main().findByRole('button', { name: 'Амалҳо' }));
  await userEvent.click(main().getByRole('button', { name: 'Шикоят' }));
  await userEvent.click(window_().getByRole('button', { name: 'Спам' }));
  expect((await window_().findByRole('alert')).textContent).toBe('Нашуд. Аз нав кӯшиш кунед.');
  server.answers['POST /reports'] = () => refuse(404, 'NOT_FOUND');
  await userEvent.click(window_().getByRole('button', { name: 'Спам' }));
  expect(await window_().findByText('Ин чиз дигар дастрас нест.')).toBeDefined();
  server.answers['POST /reports'] = () => new Response(null, { status: 204 });
  await reportAs('Спам');
});
