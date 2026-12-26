// The menu "Create", the new form of a post, Reels and the ad (035).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeCanvas, photo } from '../../test/fake-canvas';
import { anna, noNetwork, profileOf, refuse, startFakeServer } from '../../test/fake-server';
import { resetVideo, videoFile } from '../../test/fake-video';
import { address, openSite } from '../../test/open-site';
import type { PostView } from '../post/api';

vi.mock('mediabunny', async () => (await import('../../test/fake-video')).library);

const post: PostView = {
  id: '9', author: { id: '1', username: 'anna', fullName: 'Anna Karimova', avatarUrl: null },
  caption: 'Салом', hashtags: [], media: [{ id: 'file1', kind: 'IMAGE', url: '/api/media/file1', width: 100, height: 80 }],
  createdAt: '2026-12-24T10:00:00.000Z', editedAt: null, counts: { likes: 0, comments: 0, reposts: 0 },
  viewer: { liked: false, saved: false, reposted: false, canRepost: false, isOwner: true },
};

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  resetVideo();
  fakeCanvas();
  server = startFakeServer();
  let count = 0;
  server.answers['POST /media'] = () => {
    count += 1;
    return Response.json({ media: { id: `file${count}`, url: `/api/media/file${count}` } }, { status: 201 });
  };
  server.answers['POST /posts'] = () => Response.json({ post }, { status: 201 });
  server.answers['GET /posts/9'] = () => Response.json({ post });
  server.answers['GET /lives'] = () => Response.json({ enabled: true, items: [] });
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
const named = (name: string) => photo('png', 100, name);
const tiles = () => main().queryAllByRole('listitem').map((tile) => tile.getAttribute('aria-label'));
const button = (name: string) => main().getByRole<HTMLButtonElement>('button', { name });
const input = () => main().getByLabelText<HTMLInputElement>('Интихоби файлҳо');
const choose = (...files: File[]) => fireEvent.change(input(), { target: { files } });
const ready = (count: number) => waitFor(() => expect(main().getAllByText('Тайёр')).toHaveLength(count));
async function open(path = '/create') {
  openSite(path);
  await screen.findByRole('navigation');
}

const opener = () => screen.getByRole('button', { name: 'Сохтан' });
const items = () => within(screen.getByRole('group', { name: 'Сохтан' }));
const names = () => items().getAllByRole('listitem').map((line) => line.textContent);
const isOpen = () => screen.queryByRole('group', { name: 'Сохтан' }) !== null;

describe('the menu', () => {
  it('[035-AC1] shows five things, Escape and a press outside close it', async () => {
    await open('/');
    expect(isOpen()).toBe(false);
    await userEvent.click(opener());
    await waitFor(() => expect(names()).toEqual(['Пост', 'Reels', 'Story', 'Пахши зинда', 'Реклама']));
    expect(address()).toBe('/'); // nothing opens before the choice
    await userEvent.keyboard('{Escape}');
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(opener());

    await userEvent.click(opener());
    await userEvent.click(screen.getByTestId('create-backdrop'));
    expect(isOpen()).toBe(false);
  });

  it.each([
    ['Пост', '/create', 'Пости нав'],
    ['Reels', '/create/reel', 'Reel-и нав'],
    ['Пахши зинда', '/live', 'Пахши зинда'],
    ['Реклама', '/create/ad', 'Реклама кардан'],
  ])('[035-AC2] %s opens %s', async (name, path, title) => {
    await open('/');
    await userEvent.click(opener());
    await userEvent.click(await items().findByRole('link', { name }));
    expect(address()).toBe(path);
    expect(isOpen()).toBe(false);
    expect(opener().getAttribute('aria-current')).toBe(path.startsWith('/create') ? 'page' : null);
    expect(await main().findByRole('heading', { level: 1, name: title })).toBeDefined();
  });

  it('[035-AC2] Story opens the window of a new story', async () => {
    await open('/');
    await userEvent.click(opener());
    await userEvent.click(items().getByRole('button', { name: 'Story' }));
    expect(isOpen()).toBe(false);
    expect(screen.getByRole('dialog', { name: 'Story-и нав' })).toBeDefined();
    await userEvent.click(screen.getByRole('button', { name: 'Пӯшидан' }));
    expect(screen.queryByRole('dialog', { name: 'Story-и нав' })).toBeNull();
  });

  it.each([
    ['there are no keys', () => Response.json({ enabled: false, items: [] })],
    ['an older server', () => refuse(404, 'NOT_FOUND')],
    ['no answer', noNetwork],
  ])('[035-AC3] %s: no live broadcast, the rest works', async (_name, answer) => {
    server.answers['GET /lives'] = answer;
    await open('/search');
    await userEvent.click(opener());
    await new Promise((done) => setTimeout(done, 50));
    expect(names()).toEqual(['Пост', 'Reels', 'Story', 'Реклама']);
  });
});

describe('the new post', () => {
  it('[035-AC4] without files there is only the place for them', async () => {
    await open();
    expect(main().getByText('Сурат ва видеоро ба ин ҷо кашед')).toBeDefined();
    expect(input()).toBeDefined();
    expect(main().queryByLabelText('Матн')).toBeNull();
    expect(main().queryByRole('button')).toBeNull();
  });

  it('[035-AC5] files can be dropped, with the same limits', async () => {
    await open();
    const drop = (files: File[]) => fireEvent.drop(main().getByRole('group'), { dataTransfer: { files, types: ['Files'] } });
    drop([named('one.png'), photo('gif', 100, 'bad.gif')]);
    await ready(1);
    expect(tiles()).toEqual(['one.png']);
    expect(main().getByText('bad.gif: Танҳо JPG, PNG, WebP, MP4, WebM ё MOV')).toBeDefined();
    drop(Array.from({ length: 10 }, (_, i) => named(`${i}.png`)));
    await ready(10);
    expect(main().getByText('Танҳо 10 файл мумкин аст, боқимонда гирифта нашуд')).toBeDefined();
  });

  it('[035-AC6] the big picture, my name, the text; the arrows and the small pictures change the big one', async () => {
    await open();
    choose(named('one.png'), videoFile('trip.mp4'));
    await ready(2);
    expect(main().getByText('anna')).toBeDefined();
    expect(main().getByLabelText('Матн')).toBeDefined();
    const place = () => main().getByText(/^\d+ аз \d+$/, { selector: '[data-place]' }).textContent;
    expect(place()).toBe('1 аз 2');
    expect(main().queryByLabelText('Видео: trip.mp4')).toBeNull();
    await userEvent.click(button('Файли баъд'));
    expect(place()).toBe('2 аз 2');
    expect(main().getByLabelText<HTMLVideoElement>('Видео: trip.mp4').controls).toBe(true);
    await userEvent.click(button('Дидан: one.png'));
    expect(place()).toBe('1 аз 2');
    await userEvent.click(button('Гирифтан: one.png')); // the open one goes away, the next takes its place
    expect(main().getByLabelText('Видео: trip.mp4')).toBeDefined();
    await userEvent.click(button('Нашр'));
    await screen.findByRole('article');
    expect(server.sent.at(-1)).toEqual({ what: 'POST /posts', body: { caption: '', mediaIds: ['file2'] } });
  });

  it('[035-AC7] the arrow back asks first, "yes" leaves an empty form', async () => {
    await open();
    choose(named('one.png'));
    await ready(1);
    fireEvent.change(main().getByLabelText('Матн'), { target: { value: 'Салом' } });
    await userEvent.click(button('Ба қафо'));
    const question = within(screen.getByRole('dialog', { name: 'Постро партоем?' }));
    await userEvent.click(question.getByRole('button', { name: 'Давом додан' }));
    expect(tiles()).toEqual(['one.png']);
    expect(main().getByLabelText<HTMLTextAreaElement>('Матн').value).toBe('Салом');

    await userEvent.click(button('Ба қафо'));
    await userEvent.click(screen.getByRole('button', { name: 'Партофтан' }));
    expect(tiles()).toEqual([]);
    expect(main().queryByLabelText('Матн')).toBeNull();
    expect(main().queryByRole('button', { name: 'Ба қафо' })).toBeNull();
    expect(server.sent.filter(({ what }) => what === 'POST /posts')).toEqual([]);
  });
});

describe('a new reel', () => {
  it('[035-AC8] takes one video and publishes it', async () => {
    await open('/create/reel');
    expect(input().multiple).toBe(false);
    expect(input().accept).not.toContain('image');
    choose(videoFile('trip.mp4'));
    await ready(1);
    await userEvent.click(button('Нашр'));
    await screen.findByRole('article');
    expect(server.sent.at(-1)!.body).toEqual({ caption: '', mediaIds: ['file1'] });
  });

  it('[035-AC8] refuses a photo and a second video, and says why', async () => {
    await open('/create/reel');
    choose(named('one.png'));
    expect(await main().findByText('one.png: Барои reel танҳо видео лозим аст')).toBeDefined();
    expect(tiles()).toEqual([]);
    fireEvent.drop(main().getByRole('group'), { dataTransfer: { files: [videoFile('a.mp4'), videoFile('b.mp4')], types: ['Files'] } });
    await ready(1);
    expect(tiles()).toEqual(['a.mp4']);
    expect(main().getByText('Дар reel танҳо як видео мумкин аст')).toBeDefined();
    expect(main().queryByLabelText('Интихоби файлҳо')).toBeNull(); // no place for the second one
  });
});

describe('an ad from the menu', () => {
  const list = (items: PostView[]) => { server.answers['GET /users/anna/posts'] = () => Response.json({ items, nextCursor: null }); };

  it('[035-AC9] choose my post, then the days', async () => {
    const product = { ...post, id: '10', product: { title: 'Китоб', priceCents: 100, currency: 'TJS' as const, isSold: false } };
    list([post, product]);
    server.answers['PUT /ads/9'] = () => {
      const changed = { ...post, ad: { endsAt: '2026-12-31T10:00:00.000Z' } };
      list([changed, product]);
      return Response.json({ post: changed });
    };
    await open('/create/ad');
    await userEvent.click(await main().findByRole('button', { name: /^Пост, / })); // the thing from the shop is not here
    await userEvent.click(button('Реклама кардан'));
    await userEvent.click(main().getByRole('radio', { name: '7 рӯз' }));
    await userEvent.click(button('Сар кардан'));
    expect(await main().findByText(/^Реклама то /)).toBeDefined();
    expect(server.sent.at(-1)).toEqual({ what: 'PUT /ads/9', body: { days: 7 } });
    await userEvent.click(button('Ба қафо'));
    expect(await main().findByRole('button', { name: /^Пост, / })).toBeDefined();
  });

  it('[035-AC9] no posts, and a private account', async () => {
    list([]);
    await open('/create/ad');
    expect(await main().findByText('Ҳоло пост нест')).toBeDefined();
    cleanup();
    list([post]);
    server.answers['GET /users/anna'] = () => Response.json({ profile: profileOf(anna, { isPrivate: true }) });
    await open('/create/ad');
    expect(await main().findByText('Аккаунти шумо пӯшида аст. Барои реклама онро кушоед.')).toBeDefined();
    expect(main().queryByRole('button', { name: /^Пост, / })).toBeNull();
  });
});

describe('screen', () => {
  it('[035-AC10] the menu works with the keyboard only', async () => {
    await open('/');
    opener().focus();
    await userEvent.keyboard('{Enter}');
    expect(isOpen()).toBe(true);
    await userEvent.tab();
    expect(document.activeElement?.textContent).toBe('Пост');
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    expect(address()).toBe('/create/reel');
  });

  it.each([
    ['ru', 'Создать', /[ӣӯҳҷқғ]/i],
    ['en', 'Create', /[а-яёӣӯҳҷқғ]/i],
  ])('[035-AC10] the texts in %s', async (language, name, foreign) => {
    localStorage.setItem('lahza.lang', language);
    await open('/');
    await userEvent.click(screen.getByRole('button', { name }));
    expect(screen.getByRole('navigation').textContent).not.toMatch(foreign);
    for (const path of ['/create', '/create/reel', '/create/ad']) {
      cleanup();
      await open(path);
      expect(screen.getByRole('main').textContent).not.toMatch(foreign);
    }
  });
});
