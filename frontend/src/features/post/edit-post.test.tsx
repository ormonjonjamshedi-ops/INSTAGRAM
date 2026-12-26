import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeCanvas, photo } from '../../test/fake-canvas';
import { noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { address, openSite } from '../../test/open-site';
import type { PostView } from './api';

const file = (id: string, kind: 'IMAGE' | 'VIDEO' = 'IMAGE') => ({ id, kind, url: `/api/media/${id}`, width: 100, height: 80 });
const post: PostView = {
  id: '7', author: { id: '1', username: 'anna', fullName: 'Anna Karimova', avatarUrl: null },
  caption: 'Матни кӯҳна', hashtags: [], media: [file('a'), file('b', 'VIDEO'), file('c')],
  createdAt: '2026-12-24T10:00:00.000Z', editedAt: null, counts: { likes: 0, comments: 0, reposts: 0 },
  viewer: { liked: false, saved: false, reposted: false, canRepost: false, isOwner: true },
};

let server: ReturnType<typeof startFakeServer>;
const give = (changes: Partial<PostView> = {}) => { server.answers['GET /posts/7'] = () => Response.json({ post: { ...post, ...changes } }); };
beforeEach(() => {
  fakeCanvas();
  server = startFakeServer();
  let count = 0;
  server.answers['POST /media'] = () => {
    count += 1;
    return Response.json({ media: { id: `new${count}`, url: `/api/media/new${count}` } }, { status: 201 });
  };
  give();
  /** Like the real server: after it the post is new. */
  server.answers['PATCH /posts/7'] = () => {
    const { caption, mediaIds } = server.sent.at(-1)!.body as { caption: string; mediaIds: string[] };
    const saved = { ...post, caption, media: mediaIds.map((id) => file(id)) };
    give(saved);
    return Response.json({ post: saved });
  };
  URL.createObjectURL = () => 'blob:preview';
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

const main = () => within(screen.getByRole('main'));
const tiles = () => main().queryAllByRole('listitem').map((tile) => tile.getAttribute('aria-label'));
const button = (name: string) => main().getByRole<HTMLButtonElement>('button', { name });
const text = () => main().getByLabelText<HTMLTextAreaElement>('Матн');
const write = (value: string) => fireEvent.change(text(), { target: { value } });
const choose = (...names: string[]) =>
  fireEvent.change(main().getByLabelText('Интихоби файлҳо'), { target: { files: names.map((name) => photo('png', 100, name)) } });
const changes = () => server.sent.filter(({ what }) => what === 'PATCH /posts/7').map(({ body }) => body);
const allReady = (count: number) => waitFor(() => expect(main().getAllByText('Тайёр')).toHaveLength(count));

async function open() {
  openSite('/p/7/edit');
  await screen.findByRole('heading', { name: 'Таҳрири пост' });
}

describe('the edit screen', () => {
  it('[005-AC23] opens from the page of the post with its text and files', async () => {
    openSite('/p/7');
    await userEvent.click(await screen.findByRole('link', { name: 'Таҳрир' }));
    expect(await screen.findByRole('heading', { name: 'Таҳрири пост' })).toBeDefined();
    expect(address()).toBe('/p/7/edit');
    expect(text().value).toBe('Матни кӯҳна');
    expect(tiles()).toEqual(['Сурати 1', 'Видеои 2', 'Сурати 3']);
    expect(screen.getByRole('main').querySelector('img')?.getAttribute('src')).toBe('/api/media/a');
    await userEvent.click(button('Дидан: Видеои 2'));
    expect(main().getByLabelText('Видео: Видеои 2').getAttribute('src')).toBe('/api/media/b');
  });

  it('[005-AC23] nothing is sent before "save", "cancel" goes back', async () => {
    await open();
    write('Матни нав');
    await userEvent.click(button('Гирифтан: Сурати 1'));
    await userEvent.click(button('Баъдтар: Видеои 2'));
    expect(tiles()).toEqual(['Сурати 3', 'Видеои 2']);
    expect(server.sent).toEqual([]);
    await userEvent.click(main().getByRole('link', { name: 'Бекор кардан' }));
    expect(address()).toBe('/p/7');
    expect(await main().findByText('Матни кӯҳна')).toBeDefined();
    expect(server.sent).toEqual([]);
  });

  it('[005-AC23] a post changed on another device is shown as it is now, later answers do not wipe the text', async () => {
    openSite('/p/7');
    await screen.findByRole('article');
    give({ caption: 'Аз телефон' });
    await userEvent.click(main().getByRole('link', { name: 'Таҳрир' }));
    await screen.findByRole('heading', { name: 'Таҳрири пост' });
    expect(text().value).toBe('Аз телефон');
    write('Ман менависам');
    give({ caption: 'Боз дигар' });
    window.dispatchEvent(new Event('visibilitychange')); // the site asks again when the person comes back to it
    window.dispatchEvent(new Event('online'));
    await new Promise((done) => setTimeout(done, 50));
    expect(text().value).toBe('Ман менависам');
  });

  it('[005-AC24] saves the text, the new list of files and opens the post', async () => {
    await open();
    write('Матни нав #субҳ');
    await userEvent.click(button('Гирифтан: Видеои 2'));
    choose('new.png');
    await allReady(3);
    await userEvent.click(button('Пештар: new.png'));
    expect(tiles()).toEqual(['Сурати 1', 'new.png', 'Сурати 3']);
    await userEvent.click(button('Сабт'));
    expect(await screen.findByRole('article')).toBeDefined();
    expect(address()).toBe('/p/7');
    expect(changes()).toEqual([{ caption: 'Матни нав #субҳ', mediaIds: ['a', 'new1', 'c'] }]);
    expect(main().getByText('Матни нав #субҳ')).toBeDefined();
    expect(screen.queryByText('Матни кӯҳна')).toBeNull();
  });

  it('[005-AC25] no files, more than ten files and a long text cannot be saved', async () => {
    await open();
    choose(...Array.from({ length: 9 }, (_, i) => `n${i}.png`));
    await allReady(12);
    expect(main().getByText('Дар пост то 10 файл мумкин аст. Боз 2 файлро гиред.')).toBeDefined();
    expect(button('Сабт').disabled).toBe(true);
    await userEvent.click(button('Гирифтан: Сурати 1'));
    await userEvent.click(button('Гирифтан: n0.png'));
    expect(main().queryByText(/Дар пост то 10 файл/)).toBeNull();
    expect(button('Сабт').disabled).toBe(false);
    write('ҷ'.repeat(2201));
    expect(button('Сабт').disabled).toBe(true);
    write('');
    expect(button('Сабт').disabled).toBe(false);
    for (const name of tiles()) await userEvent.click(button(`Гирифтан: ${name}`));
    expect(button('Сабт').disabled).toBe(true);
    expect(changes()).toEqual([]);
  });

  it('[005-AC26] a failed save keeps everything, "again" saves without a second upload', async () => {
    const good = server.answers['PATCH /posts/7']!;
    server.answers['PATCH /posts/7'] = noNetwork;
    await open();
    write('Матни нав');
    choose('new.png');
    await allReady(4);
    await userEvent.click(button('Пештар: new.png'));
    await userEvent.click(button('Сабт'));
    expect((await main().findByRole('alert')).textContent).toContain('Сервер ҷавоб надод');
    expect(address()).toBe('/p/7/edit');
    expect(text().value).toBe('Матни нав');
    expect(tiles()).toEqual(['Сурати 1', 'Видеои 2', 'new.png', 'Сурати 3']);
    server.answers['PATCH /posts/7'] = good;
    await userEvent.click(button('Аз нав'));
    await screen.findByRole('article');
    expect(changes()).toEqual(Array(2).fill({ caption: 'Матни нав', mediaIds: ['a', 'b', 'new1', 'c'] }));
    expect(server.sent.filter(({ what }) => what.startsWith('POST /media'))).toHaveLength(1);
  });

  it.each([
    ['a file is gone', () => refuse(400, 'VALIDATION_ERROR', { mediaIds: 'INVALID' }), 'Ягон файл дигар дастрас нест'],
    ['the post is gone', () => refuse(404, 'NOT_FOUND'), 'Ин пост дигар нест'],
  ])('[005-AC26] %s: the reason is shown', async (_name, answer, message) => {
    server.answers['PATCH /posts/7'] = answer;
    await open();
    await userEvent.click(button('Сабт'));
    expect((await main().findByRole('alert')).textContent).toContain(message);
    expect(address()).toBe('/p/7/edit');
  });
});

describe('who may edit', () => {
  it('[005-AC17] a stranger has no edit link, and the address gives the unavailable page', async () => {
    give({ author: { ...post.author, id: '2', username: 'bobur' }, viewer: { ...post.viewer, isOwner: false } });
    openSite('/p/7');
    await screen.findByRole('article');
    expect(main().queryByRole('link', { name: 'Таҳрир' })).toBeNull();
    cleanup();
    openSite('/p/7/edit');
    expect(await screen.findByText('Саҳифа дастрас нест')).toBeDefined();
    expect(screen.queryByLabelText('Матн')).toBeNull();
  });

  it('[005-AC6] a hidden or missing post gives the unavailable page', async () => {
    openSite('/p/nothing/edit');
    expect(await screen.findByText('Саҳифа дастрас нест')).toBeDefined();
  });

  it('[005-AC9] no answer: "again" opens the form', async () => {
    server.answers['GET /posts/7'] = noNetwork;
    openSite('/p/7/edit');
    expect(await screen.findByText('Пост бор нашуд')).toBeDefined();
    give();
    await userEvent.click(button('Аз нав'));
    expect(await screen.findByRole('heading', { name: 'Таҳрири пост' })).toBeDefined();
  });
});

it.each([['ru', 'Сохранить', /[ӣӯҳҷқғ]/i], ['en', 'Save', /[а-яёӣӯҳҷқғ]/i]] as const)('[005-AC28] the edit screen in %s', async (language, save, foreign) => {
  localStorage.setItem('lahza.lang', language);
  give({ caption: 'text' });
  server.answers['PATCH /posts/7'] = () => refuse(404, 'NOT_FOUND');
  openSite('/p/7/edit');
  await userEvent.click(await screen.findByRole('button', { name: save }));
  await main().findByRole('alert');
  const labels = [...screen.getByRole('main').querySelectorAll('[aria-label]')].map((part) => part.getAttribute('aria-label'));
  expect(screen.getByRole('main').textContent + labels.join(' ')).not.toMatch(foreign);
});
