import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { noNetwork, startFakeServer } from '../../test/fake-server';
import { address, openSite } from '../../test/open-site';
import { groupOf, type Notification } from './api';

const DAY = 24 * 60 * 60 * 1000;
const START = Date.now() - 10 * DAY;
/** A notification of the given day: a bigger number is newer. */
const at = (day: number) => new Date(START + day * DAY).toISOString();
const made = (key: string, day: number, changes: Partial<Notification> = {}): Notification => ({
  key, type: 'POST_LIKE', createdAt: at(day), text: null, post: { id: 'post', cover: { kind: 'IMAGE', url: '/api/media/cover' } },
  actor: { id: key, username: key, fullName: `Name ${key}`, avatarUrl: null }, followState: null, ...changes,
});
const answer = (items: Notification[], seenAt: string | null = null, nextCursor: string | null = null) => () => Response.json({ items, nextCursor, seenAt });

let server: ReturnType<typeof startFakeServer>;
const main = () => within(screen.getByRole('main'));
const menuLink = () => within(screen.getByRole('navigation')).getByRole('link', { name: /Огоҳиномаҳо/ });
const row = (name: string) => main().findByRole('link', { name: new RegExp(`^${name} `) });
const seen = () => server.sent.filter((one) => one.what === 'PUT /me/notifications/seen').map((one) => one.body);
async function open(path = '/notifications') {
  openSite(path);
  await screen.findByRole('navigation');
}

beforeEach(() => {
  server = startFakeServer();
  server.answers['PUT /me/notifications/seen'] = () => new Response(null, { status: 204 });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('notifications', () => {
  it('[016-AC9] shows who, what and when, ten at a time without repeats', async () => {
    server.answers['GET /me/notifications?limit=10'] = answer([made('bobur', 5, { type: 'COMMENT', text: 'Зебо!' }), made('sabo', 4)], null, 'next');
    server.answers['GET /me/notifications?limit=10&cursor=next'] = answer([made('sabo', 4), made('zara', 3)]);
    await open();
    expect((await row('bobur')).textContent).toContain('bobur дар пости шумо коммент навишт: Зебо!5 рӯз');
    await userEvent.click(main().getByRole('button', { name: 'Боз нишон деҳ' }));
    await row('zara');
    expect(main().getAllByRole('listitem')).toHaveLength(3);
    expect(main().queryByRole('button', { name: 'Боз нишон деҳ' })).toBeNull();
  });

  it('[016-AC10] the number in the menu, more than 99, and zero is hidden', async () => {
    let total = 7;
    server.answers['GET /me/notifications/count'] = () => Response.json({ total });
    await open('/');
    await waitFor(() => expect(menuLink().textContent).toContain('Навиҳо: 7'));
    cleanup();
    total = 120;
    await open('/');
    await waitFor(() => expect(menuLink().textContent).toContain('99+'));
    cleanup();
    total = 0;
    await open('/');
    expect(menuLink().textContent).toBe('Огоҳиномаҳо');
  });

  it('[016-AC11] opening the page clears the number, the new ones stay marked until I leave', async () => {
    let seenAt: string | null = at(4);
    server.answers['GET /me/notifications'] = () => answer([made('bobur', 5), made('sabo', 4)], seenAt)();
    server.answers['GET /me/notifications/count'] = () => Response.json({ total: seenAt === at(4) ? 1 : 0 });
    server.answers['PUT /me/notifications/seen'] = () => {
      seenAt = at(5);
      return new Response(null, { status: 204 });
    };
    await open();
    await row('bobur');
    await waitFor(() => expect(menuLink().textContent).toBe('Огоҳиномаҳо'));
    expect(seen()).toEqual([{ until: at(5) }]);
    expect(within((await row('bobur')).closest('li')!).getByRole('img', { name: 'Нав' })).toBeDefined();
    expect(within((await row('sabo')).closest('li')!).queryByRole('img', { name: 'Нав' })).toBeNull();

    await userEvent.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'Паёмҳо' }));
    await userEvent.click(menuLink());
    await row('bobur');
    expect(main().queryByRole('img', { name: 'Нав' })).toBeNull();
  });

  it('[016-AC12] before the first visit everything is marked', async () => {
    server.answers['GET /me/notifications'] = answer([made('bobur', 5), made('sabo', 1)]);
    await open();
    await row('bobur');
    expect(main().getAllByRole('img', { name: 'Нав' })).toHaveLength(2);
  });

  it('[016-AC13] [016-AC18] an error marks nothing, the requests line works, "again" loads the list', async () => {
    server.answers['GET /me/notifications'] = noNetwork;
    await open();
    expect((await main().findByRole('alert')).textContent).toContain('Огоҳиномаҳо бор нашуданд');
    expect(seen()).toEqual([]);
    expect(main().getByRole('link', { name: /^Дархостҳо/ }).getAttribute('href')).toBe('/notifications/requests');
    server.answers['GET /me/notifications'] = answer([made('bobur', 5)]);
    await userEvent.click(main().getByRole('button', { name: 'Аз нав' }));
    await row('bobur');
    await waitFor(() => expect(seen()).toEqual([{ until: at(5) }]));
  });

  it('[016-AC18] loading and empty; an empty list sends nothing', async () => {
    let show = (_: Response) => {};
    server.answers['GET /me/notifications'] = () => new Promise<Response>((resolve) => { show = resolve; });
    await open();
    expect(main().getByRole('status').textContent).toBe('Огоҳиномаҳо бор мешаванд');
    show(answer([])());
    expect(await main().findByText('Ҳоло огоҳинома нест')).toBeDefined();
    expect(seen()).toEqual([]);
  });

  it.each([
    ['POST_LIKE', '/p/post'],
    ['COMMENT_LIKE', '/p/post#comments'],
    ['COMMENT', '/p/post#comments'],
    ['REPLY', '/p/post#comments'],
    ['FOLLOW', '/u/bobur'],
    ['FOLLOW_REQUEST', '/notifications/requests'],
  ] as const)('[016-AC17] %s leads to %s', async (type, path) => {
    const isFollow = type === 'FOLLOW' || type === 'FOLLOW_REQUEST';
    server.answers['GET /me/notifications'] = answer([made('bobur', 5, { type, ...(isFollow && { post: null }) })]);
    await open();
    expect((await row('bobur')).getAttribute('href')).toBe(path);
    if (type !== 'FOLLOW_REQUEST') return;
    await userEvent.click(await row('bobur'));
    expect(address()).toBe(path);
  });

  it('[016-AC20] today and yesterday by the calendar of the browser, then the last seven days, then earlier', () => {
    const now = new Date(2026, 11, 25, 1, 0); // one hour after midnight
    const before = (hours: number) => groupOf(new Date(now.getTime() - hours * 60 * 60 * 1000).toISOString(), now);
    expect([before(0), before(0.9), before(1.1), before(24.9), before(25.1), before(24 * 7 - 1), before(24 * 7 + 1)])
      .toEqual(['today', 'today', 'yesterday', 'yesterday', 'week', 'week', 'earlier']);
  });

  it('[016-AC20] the next ten continue their group: no title comes twice, an empty group has no title', async () => {
    const titles = () => main().getAllByRole('heading', { level: 2 }).map((title) => title.textContent);
    const today = made('bobur', 0, { createdAt: new Date().toISOString() });
    server.answers['GET /me/notifications?limit=10'] = answer([today, made('sabo', 5)], null, 'next');
    server.answers['GET /me/notifications?limit=10&cursor=next'] = answer([made('vera', 4.5), made('zara', 1)]);
    await open();
    await row('bobur');
    expect(titles()).toEqual(['Имрӯз', 'Ин ҳафта']);
    await userEvent.click(main().getByRole('button', { name: 'Боз нишон деҳ' }));
    await row('zara');
    expect(titles()).toEqual(['Имрӯз', 'Ин ҳафта', 'Пештар']);
    expect(within(main().getByRole('region', { name: 'Ин ҳафта' })).getAllByRole('listitem')).toHaveLength(2);
  });

  it('[016-AC21] a new follower has the follow button, a request and a like do not', async () => {
    server.answers['GET /me/notifications'] = answer([
      made('bobur', 5, { type: 'FOLLOW', post: null, followState: 'none' }), made('sabo', 4, { type: 'FOLLOW_REQUEST', post: null }), made('zara', 3),
    ]);
    server.answers['PUT /users/bobur/follow'] = () => Response.json({ followState: 'following' });
    await open();
    await row('bobur');
    const buttons = () => main().getAllByRole('button').map((button) => button.getAttribute('aria-label'));
    expect(buttons()).toEqual(['Обуна шудан: bobur']);
    await userEvent.click(main().getByRole('button', { name: 'Обуна шудан: bobur' }));
    expect(await main().findByRole('button', { name: 'Обуна ҳастед: bobur' })).toBeDefined();
  });
});
