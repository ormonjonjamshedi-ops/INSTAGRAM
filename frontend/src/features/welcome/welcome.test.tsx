import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeCanvas, photo } from '../../test/fake-canvas';
import { anna, refuse, startFakeServer } from '../../test/fake-server';
import { address, openSite } from '../../test/open-site';

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer(null);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});
const click = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));
const register = async () => userEvent.click(await screen.findByRole('button', { name: 'Сохтани аккаунт' }));

describe('after the registration', () => {
  it('[003-AC21] [003-AC22] [003-AC23] photo, then friends, then my profile; both can be skipped', async () => {
    openSite('/register');
    await register();
    expect(await screen.findByRole('heading', { name: 'Сурати профил' })).toBeDefined();
    expect(address()).toBe('/welcome/photo');
    expect(screen.queryByRole('navigation')).toBeNull();
    await click('Гузаштан');
    expect(await screen.findByRole('heading', { name: 'Ёфтани дӯстон' })).toBeDefined();
    expect(address()).toBe('/welcome/friends');
    expect(screen.getByText('Ҳоло касе нест')).toBeDefined();
    await click('Давом');
    await waitFor(() => expect(address()).toBe('/u/anna'));
  });

  it('[003-AC21] a photo can be put in the first step', async () => {
    fakeCanvas();
    server.me = anna;
    openSite('/welcome/photo');
    fireEvent.change(await screen.findByLabelText('Интихоби сурат'), { target: { files: [photo()] } });
    await click('Давом');
    expect(address()).toBe('/welcome/friends');
    expect(server.me.avatarUrl).toBe('/api/media/photo');
  });

  it('[003-AC22] the wanted page opens after the steps', async () => {
    openSite('/register?next=%2Fsettings%2Faccount%3Fa%3D1');
    await register();
    await click('Гузаштан');
    await click('Давом');
    await waitFor(() => expect(address()).toBe('/settings/account?a=1'));
  });

  it.each(['https://evil.example', '//evil.example', 'javascript:alert(1)'])('[003-AC22] %s is ignored', async (bad) => {
    openSite(`/register?next=${encodeURIComponent(bad)}`);
    await register();
    await click('Гузаштан');
    await click('Давом');
    await waitFor(() => expect(address()).toBe('/u/anna'));
  });

  it('[003-AC21] a user who opens /register later goes home, not to the steps', async () => {
    openSite('/register');
    await register();
    await click('Гузаштан');
    await click('Давом');
    await waitFor(() => expect(address()).toBe('/u/anna'));
    window.history.pushState(null, '', '/register');
    window.dispatchEvent(new PopStateEvent('popstate'));
    await waitFor(() => expect(address()).toBe('/'));
  });

  it('[003-AC29] the reserved name is explained at the registration', async () => {
    server.answers['POST /auth/register'] = () => refuse(400, 'VALIDATION_ERROR', { username: 'NOT_ALLOWED' });
    openSite('/register');
    await register();
    expect(await screen.findByText('Ин username-ро гирифтан мумкин нест')).toBeDefined();
  });
});
