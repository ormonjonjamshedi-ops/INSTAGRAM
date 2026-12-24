import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { App } from './app';
import { menuItems, phoneBottom } from './menu';
import { routes } from './router';

const user = { id: '1', fullName: 'Anna Karimova', username: 'anna', email: 'anna@example.com', phone: '+992901234567' };

async function open(path = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<App router={router} />);
  await screen.findByRole('navigation');
  return router;
}
const menu = () => within(screen.getByRole('navigation'));
const main = () => within(screen.getByRole('main'));
const isDisabled = (element: HTMLElement) => (element as HTMLButtonElement | HTMLInputElement).disabled;

beforeEach(() => {
  vi.stubGlobal('fetch', async (url: string) => Response.json(url === '/api/me' ? { user } : { status: 'ok', database: 'ok' }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const pages = [
  ['Ҷустуҷӯ', '/search'],
  ['Reels', '/reels'],
  ['Паёмҳо', '/messages'],
  ['Огоҳиномаҳо', '/notifications'],
  ['Сохтан', '/create'],
  ['Профил', '/profile'],
] as const;

describe('menu', () => {
  it('[024-AC1] menu has the items in order', async () => {
    await open();
    const names = menu().getAllByRole('listitem').map((li) => li.textContent);
    expect(names).toEqual(['Асосӣ', 'Reels', 'Паёмҳо', 'Ҷустуҷӯ', 'Огоҳиномаҳо', 'Сохтан', 'Профил', 'Бештар']);
  });

  it('[024-AC2] phone places: five at the bottom, the rest on top', () => {
    expect(phoneBottom).toEqual(['home', 'search', 'create', 'reels', 'profile']);
    const top = menuItems.map((item) => item.key).filter((key) => !phoneBottom.includes(key));
    expect(top).toEqual(['messages', 'notifications', 'more']);
  });

  it('[024-AC3] only the open page has a filled icon', async () => {
    await open('/reels');
    const filled = menu().getAllByRole('link').filter((link) => link.querySelector('[data-filled="true"]'));
    expect(filled.map((link) => link.textContent)).toEqual(['Reels']);
  });

  it('[024-AC3] the messages button in the corner opens messages and hides there', async () => {
    const router = await open();
    const inCorner = () => screen.queryAllByRole('link', { name: 'Паёмҳо' }).filter((link) => !link.closest('nav'));
    await userEvent.click(inCorner()[0]!);
    expect(router.state.location.pathname).toBe('/messages');
    expect(inCorner()).toEqual([]);
  });

  it('[024-AC10] the right column shows who I am and opens my profile', async () => {
    const router = await open();
    const me = within(screen.getByRole('complementary')).getByRole('link');
    expect(me.textContent).toBe('annaAnna Karimova');
    await userEvent.click(me);
    expect(router.state.location.pathname).toBe('/profile');
  });

  it.each(pages)('[024-AC3] %s opens %s and becomes active', async (name, path) => {
    const router = await open();
    await userEvent.click(menu().getByRole('link', { name }));
    expect(router.state.location.pathname).toBe(path);
    expect(menu().getByRole('link', { name }).getAttribute('aria-current')).toBe('page');
    expect(menu().getByRole('link', { name: 'Асосӣ' }).getAttribute('aria-current')).toBeNull();
    expect(main().queryByText('Саҳифа дастрас нест')).toBeNull();
  });
});

describe('pages', () => {
  it('[024-AC4] home has stories and the empty feed', async () => {
    await open('/');
    expect(main().getByText('Story-и шумо')).toBeDefined();
    expect(main().getByText('Ҳоло пост нест')).toBeDefined();
  });

  it('[024-AC5] search page', async () => {
    await open('/search');
    expect(main().getByRole('searchbox', { name: 'Ҷустуҷӯ' })).toBeDefined();
    expect(main().getByText('Ҳоло ҷустуҷӯ нест')).toBeDefined();
  });

  it('[024-AC6] reels', async () => {
    await open('/reels');
    expect(main().getByText('Ҳоло reels нест')).toBeDefined();
  });

  it('[024-AC7] messages has a list and a chat', async () => {
    await open('/messages');
    expect(within(main().getByRole('region', { name: 'Рӯйхати сӯҳбатҳо' })).getByText('Ҳоло сӯҳбат нест')).toBeDefined();
    expect(within(main().getByRole('region', { name: 'Сӯҳбат' })).getByText('Паёмҳои шумо')).toBeDefined();
  });

  it('[024-AC8] requests are inside notifications', async () => {
    const router = await open('/notifications');
    expect(main().getByRole('heading', { name: 'Огоҳиномаҳо' })).toBeDefined();
    expect(main().getByText('Ҳоло огоҳинома нест')).toBeDefined();

    await userEvent.click(main().getByRole('link', { name: /^Дархостҳо/ }));
    expect(router.state.location.pathname).toBe('/notifications/requests');
    expect(main().getByRole('heading', { name: 'Дархостҳо' })).toBeDefined();
    expect(main().getByText('Ҳоло дархост нест')).toBeDefined();
    expect(menu().getByRole('link', { name: 'Огоҳиномаҳо' }).getAttribute('aria-current')).toBe('page');

    await userEvent.click(main().getByRole('link', { name: 'Огоҳиномаҳо' }));
    expect(router.state.location.pathname).toBe('/notifications');
  });

  it('[024-AC9] create page', async () => {
    await open('/create');
    expect(main().getByRole('heading', { name: 'Пости нав' })).toBeDefined();
    expect(main().getByText('Ҷойи сурат ва видео')).toBeDefined();
  });

  it('[024-AC10] profile shows the real user, zeros and tabs', async () => {
    await open('/profile');
    expect(main().getByRole('heading', { name: 'anna' })).toBeDefined();
    expect(main().getByText('Anna Karimova')).toBeDefined();
    expect(main().getAllByRole('listitem').map((li) => li.textContent)).toEqual(['0 пост', '0 обуначӣ', '0 обуна']);

    const texts = { Постҳо: 'Ҳоло пост нест', Репостҳо: 'Ҳоло репост нест', Захира: 'Ҳоло захира нест' };
    expect(main().getAllByRole('tab').map((tab) => tab.textContent)).toEqual(Object.keys(texts));
    for (const [name, text] of Object.entries(texts)) {
      await userEvent.click(main().getByRole('tab', { name }));
      expect(main().getByRole('tab', { name }).getAttribute('aria-selected')).toBe('true');
      expect(within(main().getByRole('tabpanel')).getByText(text)).toBeDefined();
    }
  });

  it.each([
    ['/', 'button', 'Story-и шумо'],
    ['/search', 'searchbox', 'Ҷустуҷӯ'],
    ['/messages', 'button', 'Паём навиштан'],
    ['/create', 'button', 'Интихоб аз компютер'],
    ['/profile', 'button', 'Таҳрири профил'],
  ])('[024-AC11] unfinished controls are disabled: %s', async (path, role, name) => {
    await open(path);
    expect(isDisabled(main().getByRole(role, { name }))).toBe(true);
  });

  it.each([
    ['ru', '/search', 'Поиска пока нет'],
    ['ru', '/profile', 'Пока нет публикаций'],
    ['en', '/messages', 'Your messages'],
    ['en', '/create', 'New post'],
  ])('[024-AC12] pages in three languages: %s %s', async (language, path, text) => {
    localStorage.setItem('lahza.lang', language);
    await open(path);
    expect(main().getByText(text)).toBeDefined();
    expect(screen.getByRole('main').textContent).not.toMatch(/[ӣӯҳҷқғ]/i);
  });
});
