import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeCanvas, photo } from '../../test/fake-canvas';
import { anna, noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { openSite } from '../../test/open-site';
import { makeSmall } from '../media/make-small';

const MB = 1024 * 1024;
let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});
const choose = async (file: File) =>
  fireEvent.change(await screen.findByLabelText('Интихоби сурат'), { target: { files: [file] } });
const photos = () => [...document.querySelectorAll('img[src="/api/media/photo"]')];

describe('make small', () => {
  it.each([
    [3000, 1500, '1440x720'],
    [1000, 4000, '360x1440'],
    [500, 400, '500x400'],
    [9000, 2, '1440x1'],
  ])('[003-AC16] %i x %i becomes %s', async (width, height, size) => {
    const drawn = fakeCanvas({ width, height });
    await makeSmall(photo());
    expect(drawn).toEqual([`draw 0 0 ${size}`, `${size} image/webp 0.85`]);
  });

  it('[003-AC16] a heavy picture gets a lower quality until it is under 3 MB', async () => {
    fakeCanvas({ bytes: (quality) => quality * 6 * MB });
    const small = await makeSmall(photo());
    expect(small.file.size).toBeLessThanOrEqual(3 * MB);
  });

  it('[003-AC16] a browser without WebP makes JPEG', async () => {
    fakeCanvas({ canWebp: false });
    expect((await makeSmall(photo())).file.type).toBe('image/jpeg');
  });

  it.each(['jpeg', 'png', 'webp'] as const)('[003-AC16] %s up to 10 MB is accepted', async (kind) => {
    fakeCanvas();
    await expect(makeSmall(photo(kind, 10 * MB))).resolves.toBeDefined();
  });
});

describe('photo of the profile', () => {
  it('[003-AC16] the chosen photo is sent and appears in the page and in the menu', async () => {
    fakeCanvas();
    openSite('/settings/profile');
    await choose(photo());
    await waitFor(() => expect(screen.getByRole('main').querySelector('img[src="/api/media/photo"]')).not.toBeNull());
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: 'Профил' }).querySelector('img')).not.toBeNull();
    expect(server.sent.map((call) => call.what)).toEqual(['POST /media?width=1440&height=720', 'PUT /me/avatar']);
    expect((server.sent[0]!.body as Blob).type).toBe('image/webp');
    expect(server.sent[1]!.body).toEqual({ mediaId: 'photo' });
  });

  it.each([
    ['too big', () => photo('png', 10 * MB + 1), false, 'Сурат аз 10 МБ калон аст'],
    ['GIF named PNG', () => photo('gif'), false, 'Танҳо JPG, PNG ё WebP'],
    ['broken', () => photo('png'), true, 'Файл вайрон аст, сурати дигарро интихоб кунед'],
  ])('[003-AC17] %s: the reason is shown, the old photo stays', async (_name, file, isBroken, text) => {
    server.me = { ...anna, avatarUrl: '/api/media/photo' };
    fakeCanvas({ isBroken });
    openSite('/settings/profile');
    await choose(file());
    expect((await screen.findByRole('alert')).textContent).toContain(text);
    expect(server.sent).toEqual([]);
    expect(photos().length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Аз нав' })).toBeNull();
  });

  it('[003-AC19] the photo can be removed', async () => {
    server.me = { ...anna, avatarUrl: '/api/media/photo' };
    openSite('/settings/profile');
    await userEvent.click(await screen.findByRole('button', { name: 'Нест кардани сурат' }));
    await waitFor(() => expect(photos()).toEqual([]));
    expect(server.sent).toEqual([{ what: 'DELETE /me/avatar', body: undefined }]);
    expect(screen.queryByRole('button', { name: 'Нест кардани сурат' })).toBeNull();
  });

  it.each([
    ['upload', 'POST /media', noNetwork],
    ['saving', 'PUT /me/avatar', () => refuse(500, 'INTERNAL_ERROR')],
  ])('[003-AC28] failed %s: an error, and the same photo can be sent again', async (_name, what, failure) => {
    fakeCanvas();
    server.answers[what] = failure;
    openSite('/settings/profile');
    await choose(photo());
    await screen.findByRole('alert');
    expect(photos()).toEqual([]);
    delete server.answers[what];
    await userEvent.click(screen.getByRole('button', { name: 'Аз нав' }));
    await waitFor(() => expect(photos().length).toBeGreaterThan(0));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['/settings/profile', 'button', 'Сабт кардан'],
    ['/welcome/photo', 'button', 'Гузаштан'],
  ])('[003-AC28] %s waits for the photo, so its error is not lost', async (path, role, name) => {
    fakeCanvas();
    let fail: (error: Error) => void = () => {};
    server.answers['POST /media'] = () => new Promise((_, reject) => { fail = reject; });
    openSite(path);
    await choose(photo());
    await screen.findByText('Сурат сабт мешавад');
    await waitFor(() => expect(server.sent).toHaveLength(1));
    expect(screen.getByRole<HTMLButtonElement>(role, { name }).disabled).toBe(true);
    fail(new TypeError('no network'));
    expect(await screen.findByRole('alert')).toBeDefined();
    await waitFor(() => expect(screen.queryByRole<HTMLButtonElement>('button', { name })?.disabled).not.toBe(true));
  });

  it('[003-AC28] the photo buttons wait while the form is being saved', async () => {
    server.me = { ...anna, avatarUrl: '/api/media/photo' };
    server.answers['PATCH /me'] = () => new Promise(() => {});
    openSite('/settings/profile');
    await userEvent.click(await screen.findByRole('button', { name: 'Сабт кардан' }));
    expect(screen.getByLabelText<HTMLInputElement>('Интихоби сурат').disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Нест кардани сурат' }).disabled).toBe(true);
  });

  it('[003-AC16] a photo that is saved after I opened my profile appears there too', async () => {
    fakeCanvas();
    let finish: (response: Response) => void = () => {};
    server.answers['PUT /me/avatar'] = () => new Promise((resolve) => { finish = resolve; });
    openSite('/settings/profile');
    await choose(photo());
    await waitFor(() => expect(server.sent).toHaveLength(2));
    await userEvent.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'Профил' }));
    await screen.findByRole('heading', { name: 'anna' });
    await userEvent.click(screen.getByRole('tab', { name: 'Репостҳо' }));
    server.me = { ...anna, avatarUrl: '/api/media/photo' };
    finish(Response.json({ user: server.me }));
    await waitFor(() => expect(screen.getByRole('main').querySelector('img[src="/api/media/photo"]')).not.toBeNull());
    expect(screen.getByRole('tab', { name: 'Репостҳо' }).getAttribute('aria-selected')).toBe('true'); // the page did not start again
  });

  it('[003-AC28] failed removing keeps the photo', async () => {
    server.me = { ...anna, avatarUrl: '/api/media/photo' };
    server.answers['DELETE /me/avatar'] = noNetwork;
    openSite('/settings/profile');
    await userEvent.click(await screen.findByRole('button', { name: 'Нест кардани сурат' }));
    expect(await screen.findByRole('alert')).toBeDefined();
    expect(photos().length).toBeGreaterThan(0);
  });
});
