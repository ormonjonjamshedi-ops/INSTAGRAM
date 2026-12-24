import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { createMemoryRouter } from 'react-router';
import { App } from './app';
import { routes } from './router';

const user = { id: '1', fullName: 'Anna', username: 'anna', email: 'anna@example.com', phone: '+992901234567' };

/** The shell is only for a logged-in user, so the fake server knows one. */
async function open(path = '/') {
  render(<App router={createMemoryRouter(routes, { initialEntries: [path] })} />);
  await screen.findByRole('navigation');
}
const menu = () => screen.getByRole('navigation');

beforeEach(() => {
  vi.stubGlobal('fetch', async (url: string) => Response.json(url === '/api/me' ? { user } : { status: 'ok', database: 'ok' }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('shell', () => {
  it('[001-AC3] opens the page and marks the item active', async () => {
    await open('/nothing-here');
    const home = within(menu()).getByRole('link', { name: 'Асосӣ' });
    expect(home.getAttribute('aria-current')).toBeNull();
    await userEvent.click(home);
    expect(home.getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Ҳоло пост нест')).toBeDefined();
  });

  it('[001-AC4] More opens language and theme choices', async () => {
    await open();
    expect(screen.queryByRole('button', { name: 'Русский' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Бештар' }));
    for (const name of ['Тоҷикӣ', 'Русский', 'English', 'Равшан', 'Торик']) {
      expect(screen.getByRole('button', { name })).toBeDefined();
    }
    await userEvent.click(screen.getByRole('button', { name: 'Торик' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    await userEvent.click(screen.getByRole('button', { name: 'Русский' }));
    expect(within(menu()).getByRole('link', { name: 'Главная' })).toBeDefined();
  });

  it('[001-AC5] empty suggestions message', async () => {
    await open();
    expect(within(screen.getByRole('complementary')).getByText('Ҳоло тавсия нест')).toBeDefined();
  });

  it('[001-AC6] empty home message', async () => {
    await open();
    expect(within(screen.getByRole('main')).getByText('Ҳоло пост нест')).toBeDefined();
  });

  it('[001-AC7] unknown address shows unavailable page with home link', async () => {
    await open('/menyu-nest');
    const main = screen.getByRole('main');
    expect(within(main).getByText('Саҳифа дастрас нест')).toBeDefined();
    expect(within(main).getByRole('link').getAttribute('href')).toBe('/');
  });

  it('[001-AC23] the closed menu shows only the icon of the logo', async () => {
    await open();
    const logo = within(menu()).getByRole('img', { name: 'Lahza' }); // screen readers hear the name
    expect(logo.getAttribute('src')).toContain('svg');
    expect(within(menu()).queryByText('Lahza')).toBeNull();
  });

  it('[001-AC23] the written name of the logo appears on mouse over', async () => {
    await open();
    const [, name] = menu().querySelectorAll('img');
    expect(name!.getAttribute('alt')).toBe(''); // the icon already says "Lahza"
    expect(name!.classList.contains('md:opacity-0')).toBe(true);
    expect(name!.classList.contains('md:group-hover/menu:opacity-100')).toBe(true);
  });

  it('[024-AC1] the menu is closed: only icons, the names appear on mouse over', async () => {
    await open();
    const items = within(menu()).getAllByRole('listitem');
    expect(items).toHaveLength(8);
    for (const item of items) {
      const name = item.querySelector('a span:last-child, button span:last-child')!;
      expect(name.textContent).toBeTruthy(); // screen readers always hear it
      expect(name.classList.contains('md:opacity-0')).toBe(true);
      expect(name.classList.contains('md:group-hover/menu:opacity-100')).toBe(true);
    }
  });

  it('[001-AC23] Lahza in the menu and the tab title', async () => {
    await open('/menyu-nest');
    expect(within(menu()).getByRole('img', { name: 'Lahza' })).toBeDefined();
    expect(readFileSync(`${import.meta.dirname}/../../index.html`, 'utf8')).toContain('<title>Lahza</title>');
  });
});
