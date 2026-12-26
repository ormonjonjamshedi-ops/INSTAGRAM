import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import { startFakeServer } from '../test/fake-server';
import { addresses, openSite } from '../test/open-site';

const pages = {
  '/': 'Ҳоло пост нест',
  '/reels': 'Ҳоло reels нест',
  '/messages': 'Паёмҳои шумо',
  '/messages/requests': 'Паёмҳои шумо',
  '/search': 'Ҳоло пост нест',
  '/notifications': 'Ҳоло огоҳинома нест',
  '/notifications/requests': 'Ҳоло дархост нест',
  '/create': 'Пости нав',
  '/create/reel': 'Reel-и нав',
  '/create/ad': 'Реклама кардан',
  '/live': 'Пахши зинда',
  '/profile': 'anna',
  '/settings/profile': 'Таҳрири профил',
  '/shop/new': 'Барои гузоштани мол аввал «Ман фрӯшанда»-ро дар танзимот фаъол кунед.',
  '/stories/archive': 'Архиви story',
  '/admin/reports': 'Саҳифа дастрас нест', // anna is not an admin
  '/admin/banned': 'Саҳифа дастрас нест',
  '/settings/blocked': 'Шумо касеро блок накардаед',
  '/settings/account': 'Танзимоти аккаунт',
};

beforeEach(() => {
  startFakeServer();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('[025-AC2] every address has its page', () => {
  expect(addresses.sort()).toEqual([...Object.keys(pages), '/login', '/register', '/forgot-password', '/welcome/photo', '/welcome/friends'].sort());
});

it.each(Object.entries(pages))('[025-AC2] %s opens its own page inside the menu', async (path, text) => {
  openSite(path);
  await screen.findByRole('navigation');
  expect((await within(await screen.findByRole('main')).findAllByText(text)).length).toBeGreaterThan(0);
});
