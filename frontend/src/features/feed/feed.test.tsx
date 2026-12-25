import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { noNetwork, startFakeServer } from '../../test/fake-server';
import { openSite } from '../../test/open-site';
import { postDate, type PostView } from '../post/api';
import type { FeedItem } from './api';

let server: ReturnType<typeof startFakeServer>;
let scrollToEnd: () => void;
beforeEach(() => {
  server = startFakeServer();
  scrollToEnd = () => { throw new Error('nobody waits for the end of the list'); };
  // В jsdom нет прокрутки: тест сам говорит, что человек дошёл до конца.
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
      scrollToEnd = () => act(() => callback([{ isIntersecting: true }]));
    }
    observe() {}
    disconnect() {}
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const person = (username: string) => ({ id: username, username, fullName: username, avatarUrl: null });
const postOf = (id: string, liked = false): PostView => ({
  id, author: person('bobur'), caption: `Матни ${id}`, hashtags: [],
  media: [{ id: `photo-${id}`, kind: 'IMAGE', url: `/api/media/photo-${id}`, width: 100, height: 80 }],
  createdAt: '2026-12-24T10:00:00.000Z', editedAt: null, counts: { likes: liked ? 1 : 0, comments: 2, reposts: 0 },
  viewer: { liked, saved: false, reposted: false, canRepost: true, isOwner: false },
});
const item = (id: string, changes: Partial<FeedItem> = {}): FeedItem =>
  ({ key: id, section: 'following', repostedBy: null, post: postOf(id), ...changes });
const answer = (items: FeedItem[], nextCursor: string | null = null) => () => Response.json({ items, nextCursor });
const main = () => within(screen.getByRole('main'));
/** Открывает главную страницу и ждёт, пока сайт узнает человека. */
async function openHome() {
  openSite('/');
  await screen.findByText('Story-и шумо');
}

describe('the feed', () => {
  it('[007-AC9] a card has the author, the files, the text and the buttons', async () => {
    server.answers['GET /feed'] = answer([item('1', { repostedBy: person('sabo') })]);
    await openHome();
    const card = within(await main().findByRole('article'));
    expect(card.getByText('sabo репост кард')).toBeDefined();
    expect(card.getByRole('link', { name: 'bobur' }).getAttribute('href')).toBe('/u/bobur');
    expect(card.getByRole('img', { name: 'Сурати 1 аз 1' })).toBeDefined();
    expect(card.getByText('Матни 1')).toBeDefined();
    expect(card.getByRole('button', { name: 'Like мондан (0)' })).toBeDefined();
    expect(card.getByRole('button', { name: 'Комментҳо (2)' })).toBeDefined(); // it opens the window: comments-window.test.tsx
    expect(card.getByRole('link', { name: postDate('2026-12-24T10:00:00.000Z') }).getAttribute('href')).toBe('/p/1');
  });

  it('[007-AC10] the end of the list asks for the next part, a repeated post is shown once', async () => {
    server.answers['GET /feed?limit=10'] = answer([item('1'), item('2')], 'following.abc');
    server.answers['GET /feed?limit=10&cursor=following.abc'] = answer([item('2'), item('3')]);
    await openHome();
    await main().findByText('Матни 2');
    expect(main().queryByText('Матни 3')).toBeNull();
    scrollToEnd();
    await main().findByText('Матни 3');
    expect(main().getAllByRole('article')).toHaveLength(3);
  });

  it('[007-AC11] the heading stands once before the suggested posts', async () => {
    server.answers['GET /feed'] = answer([item('1'), item('2', { section: 'suggested' }), item('3', { section: 'suggested' })]);
    await openHome();
    const heading = await main().findByRole('heading', { name: 'Тавсияҳо барои шумо' });
    const [first, second] = main().getAllByRole('article');
    expect(first!.compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(second!.compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_PRECEDING);
  });

  it('[007-AC12] empty, loading, error with a retry', async () => {
    let fail: () => void = () => {};
    server.answers['GET /feed'] = () => new Promise((_, reject) => { fail = () => reject(new TypeError('no network')); });
    await openHome();
    expect(await main().findByText('Лента бор мешавад')).toBeDefined();
    fail();
    const alert = within(await main().findByRole('alert'));
    expect(alert.getByText('Лента бор нашуд')).toBeDefined();
    server.answers['GET /feed'] = answer([]);
    await userEvent.click(alert.getByRole('button', { name: 'Аз нав' }));
    expect(await main().findByText('Ҳоло пост нест')).toBeDefined();
  });

  it('[007-AC12] an error of the next part keeps the posts', async () => {
    const next = 'GET /feed?limit=10&cursor=following.abc';
    server.answers['GET /feed?limit=10'] = answer([item('1')], 'following.abc');
    server.answers[next] = noNetwork;
    await openHome();
    await main().findByText('Матни 1');
    scrollToEnd();
    const alert = within(await main().findByRole('alert'));
    expect(main().getByText('Матни 1')).toBeDefined();
    server.answers[next] = answer([item('2')]);
    await userEvent.click(alert.getByRole('button', { name: 'Аз нав' }));
    await main().findByText('Матни 2');
    expect(main().queryByRole('alert')).toBeNull();
  });

  it('[007-AC13] a like changes the card at once', async () => {
    server.answers['GET /feed'] = answer([item('1')]);
    server.answers['PUT /posts/1/like'] = () => {
      server.answers['GET /feed'] = () => new Promise(() => {}); // новый ответ ленты ещё не пришёл
      return new Response(null, { status: 204 });
    };
    await openHome();
    await userEvent.click(await main().findByRole('button', { name: 'Like мондан (0)' }));
    expect(await main().findByRole('button', { name: 'Like-ро гирифтан (1)' })).toBeDefined();
  });

  it('[007-AC13] a follow asks the feed again', async () => {
    server.answers['GET /users/suggestions'] = () => Response.json({ items: [{ ...person('madina'), followState: 'none' }], nextCursor: null });
    server.answers['PUT /users/madina/follow'] = () => {
      server.answers['GET /feed'] = answer([item('1')]);
      return Response.json({ followState: 'following' });
    };
    await openHome();
    await main().findByText('Ҳоло пост нест');
    await userEvent.click(await screen.findByRole('button', { name: /madina/ }));
    await waitFor(() => expect(main().getByText('Матни 1')).toBeDefined());
  });
});
