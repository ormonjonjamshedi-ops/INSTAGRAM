// @names and hashtags in the text of a post, a reel and a comment are links.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDialog } from '../../test/fake-dialog';
import { refuse, startFakeServer } from '../../test/fake-server';
import { address, openSite } from '../../test/open-site';
import type { CommentView } from '../comments/api';
import type { PostView } from './api';
import { LinkedText } from './linked-text';

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer();
  fakeDialog();
  HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  HTMLMediaElement.prototype.pause = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

const person = (username: string) => ({ id: username, username, fullName: username, avatarUrl: null });
const post: PostView = {
  id: '7', author: person('bobur'), caption: 'Бо @Vera.k дар #Душанбе', hashtags: ['душанбе'],
  media: [{ id: 'v', kind: 'VIDEO', url: '/api/media/v', width: 720, height: 1280 }],
  createdAt: '2026-12-25T10:00:00.000Z', editedAt: null, counts: { likes: 0, comments: 1, reposts: 0 },
  viewer: { liked: false, saved: false, reposted: false, canRepost: true, isOwner: false },
};
const commentOf = (id: string, text: string, replies = 0): CommentView => ({
  id, parentId: null, author: person('karim'), text, photo: null, createdAt: '2026-12-25T10:00:00.000Z',
  counts: { likes: 0, replies }, viewer: { liked: false, canDelete: false },
});

/** The same post is in the feed, on its own page and in Reels. */
function open(path: string) {
  server.answers['GET /feed'] = () => Response.json({ items: [{ key: '7', section: 'following', repostedBy: null, post }], nextCursor: null });
  server.answers['GET /reels'] = () => Response.json({ items: [{ followState: 'none', likedBy: [], post }], nextCursor: null });
  server.answers['GET /posts/7'] = () => Response.json({ post });
  server.answers['GET /posts/7/comments'] = () => Response.json({ items: [commentOf('1', 'ба @Vera.k нигар', 1)], nextCursor: null, canReact: true });
  server.answers['GET /comments/1/replies'] = () => Response.json({ items: [{ ...commentOf('2', 'не, ба @sabo'), parentId: '1' }], nextCursor: null });
  openSite(path);
}
const linkTo = async (name: string) => (await screen.findAllByRole('link', { name }))[0]!.getAttribute('href');

/** The links of a text, for example ['@anna → /u/anna']. */
function linksOf(text: string, hashtags?: string[]) {
  const { container, unmount } = render(<p><LinkedText text={text} hashtags={hashtags} /></p>);
  expect(container.textContent).toBe(text); // not one letter is lost
  const links = [...container.querySelectorAll('a')].map((link) => `${link.textContent} → ${link.getAttribute('href')}`);
  unmount();
  return links;
}

describe('where the links are', () => {
  it.each(['/', '/p/7', '/reels'])('[028-AC1] [028-AC2] the text of a post at %s', async (path) => {
    open(path);
    expect(await linkTo('@Vera.k')).toBe('/u/vera.k');
    expect(await linkTo('#Душанбе')).toBe(`/tags/${encodeURIComponent('душанбе')}`);
  });

  it('[028-AC1] a comment and a reply', async () => {
    open('/p/7');
    const comment = (await screen.findByText(/нигар/)).closest('article')!;
    expect(within(comment).getByRole('link', { name: '@Vera.k' }).getAttribute('href')).toBe('/u/vera.k');
    await userEvent.click(screen.getByRole('button', { name: /^Дидани ҷавобҳо/ }));
    expect(await linkTo('@sabo')).toBe('/u/sabo');
  });
});

describe('what is a name', () => {
  it('[028-AC1] several names, new lines and marks around them', () => {
    expect(linksOf('@anna, (@bobur)\n@vera_1! @sabo-ро')).toEqual(['@anna → /u/anna', '@bobur → /u/bobur', '@vera_1 → /u/vera_1', '@sabo → /u/sabo']);
  });

  it('[028-AC3] the point at the end of a sentence is not a part of the name', () => {
    expect(linksOf('Ин @anna. Ва @vera.k...')).toEqual(['@anna → /u/anna', '@vera.k → /u/vera.k']);
  });

  it.each([
    'ali@mail.com', 'a.b-c+d@mail.com', '@ab', `@${'a'.repeat(31)}`, '@@anna', '@анна', '@annaа', '@anna@mail', '@ anna', '@ab.', '@...', '@anna_а', '@vera.kа',
  ])('[028-AC3] %s stays a usual text', (text) => {
    expect(linksOf(text)).toEqual([]);
  });

  it('[028-AC3] a name that was cut in a short text is not a link', () => {
    expect(linksOf('бо @zari…')).toEqual([]);
    expect(linksOf('бо @vera.k…')).toEqual([]); // and not a link to @vera
  });

  it('[028-AC2] only the hashtags that the server has named', () => {
    expect(linksOf('#Субҳ #дигар', ['субҳ'])).toEqual([`#Субҳ → /tags/${encodeURIComponent('субҳ')}`]);
    expect(linksOf('#Субҳ')).toEqual([]);
  });

  it('[028-AC1] HTML in the text stays a text', () => {
    expect(linksOf('<b>@anna</b> <img src=x>')).toEqual(['@anna → /u/anna']);
  });
});

it('[028-AC4] a name that nobody has is the same link, its page is not available', async () => {
  server.answers['GET /users/vera.k'] = () => refuse(404, 'NOT_FOUND');
  open('/p/7');
  await userEvent.click((await screen.findAllByRole('link', { name: '@Vera.k' }))[0]!);
  expect(await screen.findByText('Саҳифа дастрас нест')).toBeDefined();
  expect(address()).toBe('/u/vera.k');
});

it.each(['/', '/reels'])('[028-AC5] a name in the comments over %s closes them and opens the profile', async (path) => {
  server.answers['GET /users/vera.k'] = () => refuse(404, 'NOT_FOUND');
  open(path);
  await userEvent.click(await screen.findByRole('button', { name: 'Комментҳо (1)' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Комментҳо (1)' }));
  await userEvent.click(await dialog.findByRole('link', { name: '@Vera.k' }));
  await waitFor(() => expect(address()).toBe('/u/vera.k'));
  expect(screen.queryByRole('dialog')).toBeNull();
});
