import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { createI18n } from '../i18n';
import { ServerStatusBanner } from './server-status-banner';

const ok = () => new Response('{"status":"ok","database":"ok"}');
const silent = (_: string, init: RequestInit) =>
  new Promise<Response>((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted'))));

const open = (fetcher: (url: string, init: RequestInit) => Promise<Response>) => {
  vi.stubGlobal('fetch', vi.fn(fetcher));
  render(
    <I18nextProvider i18n={createI18n()}>
      <ServerStatusBanner />
    </I18nextProvider>,
  );
};
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const waking = () => screen.queryByText('Сервер бедор мешавад');
const failed = () => screen.queryByText('Сервер ҷавоб намедиҳад');

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('server status', () => {
  it.each([
    ['silence', silent],
    ['an error answer', async () => new Response('{}', { status: 503 })],
    ['a page instead of JSON', async () => new Response('<html></html>')],
  ])('[001-AC10] waking message after 3 s on %s', async (_, fetcher) => {
    open(fetcher);
    await wait(2999);
    expect(waking()).toBeNull();
    await wait(1);
    expect(waking()).not.toBeNull();
  });

  it('[001-AC11] message disappears after a valid answer', async () => {
    let up = false;
    open(async () => (up ? ok() : new Response('', { status: 502 })));
    await wait(5000);
    expect(waking()).not.toBeNull();
    up = true;
    await wait(2000);
    expect(waking()).toBeNull();
    await wait(100000);
    expect(failed()).toBeNull();
  });

  it('[001-AC12] failure and retry button after 90 s', async () => {
    open(silent);
    await wait(89999);
    expect(failed()).toBeNull();
    await wait(1);
    expect(failed()).not.toBeNull();
    expect(waking()).toBeNull();
    expect(screen.getByRole('button', { name: 'Аз нав' })).toBeDefined();
  });

  it('[001-AC13] retry restarts both timers', async () => {
    open(silent);
    await wait(90000);
    fireEvent.click(screen.getByRole('button', { name: 'Аз нав' }));
    expect(failed()).toBeNull();
    await wait(3000);
    expect(waking()).not.toBeNull();
    await wait(87000);
    expect(failed()).not.toBeNull();
  });

  it('[001-AC13] retry asks the server again and can recover', async () => {
    let up = false;
    open(async () => (up ? ok() : new Response('', { status: 502 })));
    await wait(90000);
    const before = vi.mocked(fetch).mock.calls.length;
    up = true;
    fireEvent.click(screen.getByRole('button', { name: 'Аз нав' }));
    await wait(100);
    expect(vi.mocked(fetch).mock.calls.length).toBe(before + 1);
    await wait(90000);
    expect(waking()).toBeNull();
    expect(failed()).toBeNull();
  });

  it('[001-AC11] one request cannot wait forever', async () => {
    open(silent);
    await wait(0);
    expect(vi.mocked(fetch).mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });
});
