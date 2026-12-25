import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { anna, noNetwork, profileOf, refuse, startFakeServer } from '../../test/fake-server';
import { address, openSite } from '../../test/open-site';

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer();
  const bobur = profileOf(anna, {
    id: '2', username: 'bobur', fullName: 'Bobur Aliev', bio: 'Салом\nдунё', avatarUrl: '/api/media/7', phone: '+992911111111',
    counts: { posts: 12, followers: 3, following: 5 }, isMe: false,
  });
  server.answers['GET /users/bobur'] = () => Response.json({ profile: bobur });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});
const main = () => within(screen.getByRole('main'));
const menu = () => within(screen.getByRole('navigation'));

describe('profile', () => {
  it('[003-AC1] [003-AC14] shows the photo, names, bio, numbers and the phone', async () => {
    openSite('/u/bobur');
    expect(await screen.findByRole('heading', { name: 'bobur' })).toBeDefined();
    expect(main().getByText('Bobur Aliev')).toBeDefined();
    expect(main().getByText(/Салом\s+дунё/)).toBeDefined();
    expect(main().getByRole('link', { name: '+992911111111' }).getAttribute('href')).toBe('tel:+992911111111');
    expect(main().getAllByRole('listitem').map((li) => li.textContent)).toEqual(['12 пост', '3 обуначӣ', '5 обуна']);
    expect(screen.getByRole('main').querySelector('img')?.getAttribute('src')).toBe('/api/media/7');
  });

  it('[003-AC2] a link with capital letters opens the same person', async () => {
    openSite('/u/BOBUR');
    expect(await screen.findByRole('heading', { name: 'bobur' })).toBeDefined();
  });

  it('[003-AC3] an unknown person gives the unavailable page', async () => {
    openSite('/u/nobody');
    expect(await screen.findByText('Саҳифа дастрас нест')).toBeDefined();
  });

  it('[003-AC4] my profile has all tabs and the edit link', async () => {
    openSite('/');
    await userEvent.click(await screen.findByRole('link', { name: 'Профил' }));
    expect(address()).toBe('/u/anna');
    expect(menu().getByRole('link', { name: 'Профил' }).getAttribute('aria-current')).toBe('page');
    expect((await main().findAllByRole('tab')).map((tab) => tab.textContent)).toEqual(['Постҳо', 'Reels', 'Репостҳо', 'Захирашуда', 'Писандида']);
    expect(main().getByRole('link', { name: 'Таҳрири профил' }).getAttribute('href')).toBe('/settings/profile');
  });

  it('[003-AC4] a profile of another person has no saved or liked posts and no edit link', async () => {
    openSite('/u/bobur');
    await screen.findByRole('heading', { name: 'bobur' });
    expect((await main().findAllByRole('tab')).map((tab) => tab.textContent)).toEqual(['Постҳо', 'Reels', 'Репостҳо']);
    expect(main().queryByRole('link', { name: 'Таҳрири профил' })).toBeNull();
    expect(menu().getByRole('link', { name: 'Профил' }).getAttribute('aria-current')).toBeNull();
    await userEvent.click(main().getByRole('tab', { name: 'Репостҳо' }));
    expect(main().getByText('Ҳоло репост нест')).toBeDefined();
  });

  it('[003-AC4] /profile leads to my own profile', async () => {
    openSite('/profile');
    await waitFor(() => expect(address()).toBe('/u/anna'));
  });

  it('[003-AC5] without a photo the grey picture is shown', async () => {
    openSite('/u/anna');
    await screen.findByRole('heading', { name: 'anna' });
    expect(screen.getByRole('main').querySelector('img')).toBeNull();
    expect(screen.getByRole('main').querySelector('svg circle')).not.toBeNull();
  });

  it('[003-AC6] waiting and no answer are explained, "again" works', async () => {
    let answer: (response: Response) => void = () => {};
    server.answers['GET /users/anna'] = () => new Promise((resolve) => { answer = resolve; });
    openSite('/u/anna');
    expect(await screen.findByText('Профил бор мешавад')).toBeDefined();
    answer(refuse(500, 'INTERNAL_ERROR'));
    expect(await screen.findByText('Профил бор нашуд')).toBeDefined();
    expect(screen.queryByText('Саҳифа дастрас нест')).toBeNull();

    server.answers['GET /users/anna'] = noNetwork;
    await userEvent.click(main().getByRole('button', { name: 'Аз нав' }));
    expect(await screen.findByText('Профил бор нашуд')).toBeDefined();
    delete server.answers['GET /users/anna'];
    await userEvent.click(main().getByRole('button', { name: 'Аз нав' }));
    expect(await screen.findByRole('heading', { name: 'anna' })).toBeDefined();
  });
});
