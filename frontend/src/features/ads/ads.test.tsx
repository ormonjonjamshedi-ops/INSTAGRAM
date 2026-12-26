// Ads: the buttons under my own post, the ads in the feed and in Reels.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDialog } from '../../test/fake-dialog';
import { noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { listOf, noContent, stubScroll } from '../../test/messages';
import { openSite } from '../../test/open-site';
import { postDate, type PostView } from '../post/api';
import type { ReelView } from '../reels/api';

const END = '2026-12-29T10:00:00.000Z';
const postOf = (id: string, changes: Partial<PostView> = {}): PostView => ({
  id, author: { id: '2', username: 'bobur', fullName: 'Bobur Aliev', avatarUrl: null }, caption: `Матни ${id}`, hashtags: [],
  media: [{ id: `f${id}`, kind: 'IMAGE', url: `/api/media/f${id}`, width: 100, height: 80 }],
  createdAt: '2026-12-24T10:00:00.000Z', editedAt: null, counts: { likes: 0, comments: 0, reposts: 0 },
  viewer: { liked: false, saved: false, reposted: false, canRepost: true, isOwner: false }, ...changes,
});
const mine = (changes: Partial<PostView> = {}) => {
  const post = postOf('7', changes);
  return { ...post, viewer: { ...post.viewer, isOwner: true } };
};

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer();
  stubScroll();
  fakeDialog();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});
const showPost = (post: PostView) => { server.answers[`GET /posts/${post.id}`] = () => Response.json({ post }); };
const main = () => within(screen.getByRole('main'));
const press = async (name: string) => userEvent.click(await main().findByRole('button', { name }));
async function open(path: string) {
  openSite(path);
  await screen.findByRole('navigation'); // before it there is only the loading screen
}

describe('my own post', () => {
  it('[021-AC1] I choose the time, and the post says when the ad ends', async () => {
    showPost(mine());
    server.answers['PUT /ads/7'] = () => { showPost(mine({ ad: { endsAt: END } })); return Response.json({ post: mine({ ad: { endsAt: END } }) }); };
    await open('/p/7');
    await press('Реклама кардан');
    expect(main().getAllByRole('radio').map((radio) => radio.parentElement!.textContent)).toEqual(['1 рӯз', '3 рӯз', '7 рӯз']);
    await userEvent.click(main().getByRole('radio', { name: '7 рӯз' }));
    await press('Сар кардан');
    expect(await main().findByText(`Реклама то ${postDate(END)}`)).toBeDefined();
    expect(server.sent).toEqual([{ what: 'PUT /ads/7', body: { days: 7 } }]);
    expect(main().queryByRole('button', { name: 'Реклама кардан' })).toBeNull();
  });

  it('[021-AC1] "Cancel" sends nothing', async () => {
    showPost(mine());
    await open('/p/7');
    await press('Реклама кардан');
    await press('Бекор кардан');
    expect(main().getByRole('button', { name: 'Реклама кардан' })).toBeDefined();
    expect(server.sent).toEqual([]);
  });

  it.each([
    ['PRIVATE_ACCOUNT', 403, 'Аккаунти шумо пӯшида аст. Барои реклама онро кушоед.'],
    ['ALREADY_AD', 409, 'Ин пост аллакай реклама аст.'],
    ['INTERNAL', 500, 'Нашуд. Аз нав кӯшиш кунед.'],
  ])('[021-AC2] the reason is said: %s', async (code, status, text) => {
    showPost(mine());
    server.answers['PUT /ads/7'] = () => refuse(status, code);
    await open('/p/7');
    await press('Реклама кардан');
    await press('Сар кардан');
    expect((await main().findByRole('alert')).textContent).toBe(text);
  });

  it('[021-AC2] no button under a product and under the post of another person', async () => {
    showPost(mine({ product: { title: 'Курта', priceCents: 100, currency: 'TJS', isSold: false } }));
    await open('/p/7');
    await main().findByRole('button', { name: 'Нест кардан' });
    expect(main().queryByRole('button', { name: 'Реклама кардан' })).toBeNull();
    cleanup();
    showPost(postOf('7'));
    await open('/p/7');
    await main().findByText('Матни 7');
    expect(main().queryByRole('button', { name: 'Реклама кардан' })).toBeNull();
  });

  it('[021-AC3] I stop the ad, and I may start it again', async () => {
    showPost(mine({ ad: { endsAt: END } }));
    server.answers['DELETE /ads/7'] = () => { showPost(mine()); return Response.json({ post: mine() }); };
    await open('/p/7');
    await press('Қатъ кардани реклама');
    expect(await main().findByRole('button', { name: 'Реклама кардан' })).toBeDefined();
    expect(server.sent.map(({ what }) => what)).toEqual(['DELETE /ads/7']);
  });

  it('[021-AC9] only with the keyboard', async () => {
    showPost(mine());
    server.answers['PUT /ads/7'] = () => Response.json({ post: mine({ ad: { endsAt: END } }) });
    await open('/p/7');
    (await main().findByRole('button', { name: 'Реклама кардан' })).focus();
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement).toBe(main().getByRole('radio', { name: '3 рӯз' }));
    await userEvent.keyboard('{ArrowRight}');
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(server.sent).toEqual([{ what: 'PUT /ads/7', body: { days: 7 } }]));
  });
});

describe('the feed', () => {
  const feedOf = (size: number) => () => Response.json({
    items: Array.from({ length: size }, (_, i) => ({ key: `p${i + 1}`, section: 'following', repostedBy: null, post: postOf(`p${i + 1}`) })), nextCursor: null,
  });
  const order = () => main().getAllByRole('article').map((card) => /Матни (\w+)/.exec(card.textContent!)![1]);

  it('[021-AC5] an ad stands after the posts 3 and 8, a product after 5, each one once', async () => {
    server.answers['GET /feed'] = feedOf(9);
    server.answers['GET /ads?place=feed&limit=10'] = listOf([postOf('a1')], 'next');
    server.answers['GET /ads?place=feed&limit=10&cursor=next'] = listOf([postOf('a1'), postOf('a2'), postOf('a3')]);
    server.answers['GET /products/suggested'] = listOf([postOf('g1')]);
    await open('/');
    await waitFor(() => expect(order()).toHaveLength(12));
    expect(order()).toEqual(['p1', 'p2', 'p3', 'a1', 'p4', 'p5', 'g1', 'p6', 'p7', 'p8', 'a2', 'p9']);
    expect(main().getAllByText('Реклама')).toHaveLength(2);
  });

  it.each([['two posts', 2], ['no ads', 3], ['an error', 8]])('[021-AC5] %s: the feed is as before', async (what, size) => {
    server.answers['GET /feed'] = feedOf(size);
    server.answers['GET /ads'] = what === 'an error' ? noNetwork : listOf(what === 'no ads' ? [] : [postOf('a1')]);
    await open('/');
    await main().findByText(`Матни p${size}`);
    await new Promise((done) => setTimeout(done, 50));
    expect(order()).toHaveLength(size);
    expect(main().queryByRole('alert')).toBeNull();
  });

  it('[021-AC8] a like is seen in the ad and in the usual place of the post at once', async () => {
    server.answers['GET /feed'] = feedOf(3);
    server.answers['GET /ads'] = listOf([postOf('p1')]);
    server.answers['PUT /posts/p1/like'] = () => new Promise(() => {});
    await open('/');
    const card = within((await main().findByText('Реклама')).closest('article')!);
    expect(card.getByRole('button', { name: 'Комментҳо (0)' })).toBeDefined();
    await userEvent.click(card.getByRole('button', { name: 'Like мондан (0)' }));
    await waitFor(() => expect(main().getAllByRole('button', { name: 'Like-ро гирифтан (1)' })).toHaveLength(2));
  });
});

describe('Reels', () => {
  const reelOf = (id: string): ReelView => ({
    followState: 'none', likedBy: [],
    post: postOf(id, { media: [{ id: `v${id}`, kind: 'VIDEO', url: `/api/media/v${id}`, width: 720, height: 1280 }] }),
  });
  const reels = (...ids: string[]) => () => Response.json({ items: ids.map(reelOf), nextCursor: null });
  const shown = () => screen.findByRole('article');
  const next = () => fireEvent.keyDown(document.body, { key: 'ArrowDown' });
  const video = async () => (await shown()).querySelector('video')!.getAttribute('src');

  beforeEach(() => {
    HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
    HTMLMediaElement.prototype.pause = vi.fn();
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
    HTMLElement.prototype.scrollTo = vi.fn(function scrollTo(this: HTMLElement, place: ScrollToOptions) {
      this.scrollTop = place.top!;
      fireEvent.scroll(this);
    }) as never;
    for (const id of ['1', '2', '3', '4', 'a']) server.answers[`GET /posts/${id}`] = () => Response.json({ post: reelOf(id).post });
  });

  it('[021-AC6] an ad stands after the third reel with its name, also when it is a reel from the list', async () => {
    server.answers['GET /reels'] = reels('1', '2', '3', '4');
    server.answers['GET /ads?place=reels&limit=10'] = reels('1');
    openSite('/reels');
    const seen: [string | null, boolean][] = [];
    for (let i = 0; i < 5; i += 1) {
      seen.push([await video(), within(await shown()).queryByText('Реклама') !== null]);
      next();
    }
    expect(seen).toEqual([['/api/media/v1', false], ['/api/media/v2', false], ['/api/media/v3', false], ['/api/media/v1', true], ['/api/media/v4', false]]);
  });

  it('[021-AC6] the list waits for the ads, and after an error it works without them', async () => {
    let answer: (response: Response) => void = () => {};
    server.answers['GET /reels'] = reels('1', '2', '3', '4');
    server.answers['GET /ads'] = () => new Promise((resolve) => { answer = resolve; });
    openSite('/reels');
    expect(await screen.findByText('Reels бор мешавад')).toBeDefined();
    expect(screen.queryByRole('article')).toBeNull();
    answer(refuse(500, 'INTERNAL'));
    expect(await video()).toBe('/api/media/v1');
    for (let i = 0; i < 3; i += 1) next();
    await waitFor(async () => expect(await video()).toBe('/api/media/v4'));
  });

  it('[021-AC6] no ads in the tab of friends', async () => {
    server.answers['GET /reels'] = reels('1', '2', '3', '4');
    server.answers['GET /ads'] = reels('a');
    openSite('/reels');
    await shown();
    await userEvent.click(screen.getByRole('button', { name: 'Дӯстон' }));
    for (let i = 0; i < 3; i += 1) next();
    await waitFor(async () => expect(await video()).toBe('/api/media/v4'));
  });

  it('[021-AC8] an ad that is not interesting goes away, and it is liked like a reel', async () => {
    server.answers['GET /reels'] = reels('1', '2', '3', '4');
    server.answers['GET /ads'] = reels('a');
    server.answers['PUT /posts/a/like'] = noContent;
    openSite('/reels');
    await shown();
    for (let i = 0; i < 3; i += 1) next();
    await waitFor(async () => expect(await video()).toBe('/api/media/va'));
    await userEvent.click(within(await shown()).getByRole('button', { name: 'Like мондан (0)' }));
    await waitFor(() => expect(server.sent.map(({ what }) => what)).toEqual(['PUT /posts/a/like']));
    await userEvent.click(within(await shown()).getByRole('button', { name: 'Бештар' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ҷолиб нест' }));
    await waitFor(async () => expect(await video()).toBe('/api/media/v4'));
  });
});
