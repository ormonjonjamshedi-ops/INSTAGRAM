import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import { addresses, openSite } from '../test/open-site';

const user = { id: '1', fullName: 'Anna', username: 'anna', email: 'anna@example.com', phone: '+992901234567' };

const pages = {
  '/': 'Ҳоло пост нест',
  '/reels': 'Ҳоло reels нест',
  '/messages': 'Паёмҳои шумо',
  '/search': 'Ҳоло ҷустуҷӯ нест',
  '/notifications': 'Ҳоло огоҳинома нест',
  '/notifications/requests': 'Ҳоло дархост нест',
  '/create': 'Пости нав',
  '/profile': 'anna',
  '/settings/account': 'Иваз кардани парол',
};

beforeEach(() => {
  vi.stubGlobal('fetch', async (url: string) => Response.json(url === '/api/me' ? { user } : { status: 'ok', database: 'ok' }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('[025-AC2] every address has its page', () => {
  expect(addresses.sort()).toEqual([...Object.keys(pages), '/login', '/register'].sort());
});

it.each(Object.entries(pages))('[025-AC2] %s opens its own page inside the menu', async (path, text) => {
  openSite(path);
  await screen.findByRole('navigation');
  expect(within(screen.getByRole('main')).getAllByText(text).length).toBeGreaterThan(0);
});
