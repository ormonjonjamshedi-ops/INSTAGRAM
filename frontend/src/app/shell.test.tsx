import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { createMemoryRouter } from 'react-router';
import { App } from './app';
import { routes } from './router';

const open = (path = '/') => render(<App router={createMemoryRouter(routes, { initialEntries: [path] })} />);
const menu = () => screen.getByRole('navigation');

beforeEach(() => {
  vi.stubGlobal('fetch', async () => new Response('{"status":"ok","database":"ok"}'));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('shell', () => {
  it('[001-AC9] shell renders without a session', () => {
    open();
    expect(menu()).toBeDefined();
    expect(screen.getByRole('main')).toBeDefined();
  });

  it('[001-AC2] shows only enabled menu items', () => {
    open();
    const items = within(menu()).getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toEqual(['Асосӣ', 'Бештар']);
  });

  it('[001-AC3] opens the page and marks the item active', async () => {
    open('/nothing-here');
    const home = within(menu()).getByRole('link', { name: 'Асосӣ' });
    expect(home.getAttribute('aria-current')).toBeNull();
    await userEvent.click(home);
    expect(home.getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Ҳоло пост нест')).toBeDefined();
  });

  it('[001-AC4] More opens language and theme choices', async () => {
    open();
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

  it('[001-AC5] empty suggestions message', () => {
    open();
    expect(within(screen.getByRole('complementary')).getByText('Ҳоло тавсия нест')).toBeDefined();
  });

  it('[001-AC6] empty home message', () => {
    open();
    expect(within(screen.getByRole('main')).getByText('Ҳоло пост нест')).toBeDefined();
  });

  it('[001-AC7] unknown address shows unavailable page with home link', () => {
    open('/menyu-nest');
    const main = screen.getByRole('main');
    expect(within(main).getByText('Саҳифа дастрас нест')).toBeDefined();
    expect(within(main).getByRole('link').getAttribute('href')).toBe('/');
  });

  it('[001-AC23] Lahza in the menu and the tab title', () => {
    open('/menyu-nest');
    expect(within(menu()).getByText('Lahza')).toBeDefined();
    expect(readFileSync(`${import.meta.dirname}/../../index.html`, 'utf8')).toContain('<title>Lahza</title>');
  });
});
