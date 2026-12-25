import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDialog } from '../../test/fake-dialog';
import { anna, noNetwork, profileOf, refuse, startFakeServer } from '../../test/fake-server';
import { address, openSite } from '../../test/open-site';
import { chatOf, listOf, messageOf } from '../../test/messages';
import type { ReelView } from './api';

const HEIGHT = 800;
let server: ReturnType<typeof startFakeServer>;
const playing = new Set<HTMLMediaElement>();

beforeEach(() => {
  server = startFakeServer();
  fakeDialog();
  playing.clear();
  HTMLMediaElement.prototype.play = vi.fn(function play(this: HTMLMediaElement) { playing.add(this); return Promise.resolve(); });
  HTMLMediaElement.prototype.pause = vi.fn(function pause(this: HTMLMediaElement) { playing.delete(this); });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(HEIGHT);
  HTMLElement.prototype.scrollTo = vi.fn(function scrollTo(this: HTMLElement, place: ScrollToOptions) {
    this.scrollTop = place.top!;
    fireEvent.scroll(this);
  }) as never;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

type Changes = { viewer?: Partial<ReelView['post']['viewer']>; caption?: string; hashtags?: string[]; author?: string; likes?: number } & Partial<Pick<ReelView, 'followState' | 'likedBy'>>;
const reelOf = (id: string, { viewer, caption = '', hashtags = [], author = 'bobur', likes = 3, followState = 'none', likedBy = [] }: Changes = {}): ReelView => ({
  followState, likedBy,
  post: {
    id, author: { id: `id-${author}`, username: author, fullName: author, avatarUrl: null }, caption, hashtags,
    media: [{ id: `v${id}`, kind: 'VIDEO', url: `/api/media/v${id}`, width: 720, height: 1280 }],
    createdAt: '2026-12-25T10:00:00.000Z', editedAt: null, counts: { likes, comments: 2, reposts: 1 },
    viewer: { liked: false, saved: false, reposted: false, canRepost: true, isOwner: false, ...viewer },
  },
});
const card = (username: string) => ({ id: `id-${username}`, username, fullName: username, avatarUrl: null });

function serve(reels: ReelView[], tab = 'all') {
  server.answers[`GET /reels?tab=${tab}&limit=10`] = () => Response.json({ items: reels, nextCursor: null });
  for (const { post } of reels) server.answers[`GET /posts/${post.id}`] = () => Response.json({ post });
}
const noContent = () => new Response(null, { status: 204 });
const sent = () => server.sent.map((request) => request.what);
/** The reel on the screen: the neighbours are hidden from the reader. */
const shown = () => screen.findByRole('article');
const source = async () => (await shown()).querySelector('video')?.getAttribute('src');
const surface = async (name = 'Таваққуф') => within(await shown()).findByRole('button', { name });
const tap = (element: HTMLElement) => fireEvent.click(element, { detail: 1, clientX: 40, clientY: 50 });

describe('the list', () => {
  it('[015-AC4] loading, then an error with a retry', async () => {
    let answer: (response: Response) => void = () => {};
    server.answers['GET /reels'] = () => new Promise((resolve) => { answer = resolve; });
    openSite('/reels');
    expect(await screen.findByText('Reels бор мешавад')).toBeDefined();
    answer(refuse(500, 'INTERNAL_ERROR'));
    expect(await screen.findByText('Reels бор нашуд')).toBeDefined();
    serve([reelOf('1')]);
    delete server.answers['GET /reels'];
    await userEvent.click(screen.getByRole('button', { name: 'Аз нав' }));
    expect(await source()).toBe('/api/media/v1');
  });

  it('[015-AC4] an empty list offers to add a video, and the last screen says that this is all', async () => {
    openSite('/reels');
    expect((await screen.findByRole('link', { name: 'Видео гузоштан' })).getAttribute('href')).toBe('/create');
    cleanup();
    serve([reelOf('1')]);
    openSite('/reels');
    await shown();
    expect(screen.getByText('Шумо ҳамаашро дидед')).toBeDefined();
  });

  it('[015-AC2] the next part comes before the end, without repeats', async () => {
    server.answers['GET /reels?tab=all&limit=10'] = () => Response.json({ items: [reelOf('1'), reelOf('2')], nextCursor: 'more' });
    const more = vi.fn(() => Response.json({ items: [reelOf('2'), reelOf('3')], nextCursor: null }));
    server.answers['GET /reels?tab=all&limit=10&cursor=more'] = more;
    openSite('/reels');
    await shown();
    await waitFor(() => expect(more).toHaveBeenCalledTimes(1));
    fireEvent.keyDown(document.body, { key: 'ArrowDown' });
    await waitFor(async () => expect(await source()).toBe('/api/media/v2'));
    fireEvent.keyDown(document.body, { key: 'ArrowDown' });
    await waitFor(async () => expect(await source()).toBe('/api/media/v3'));
  });

  it('[015-AC3] the tab of friends names who has liked', async () => {
    serve([reelOf('1')]);
    serve([reelOf('8', { likedBy: [card('dilnoza'), card('farrukh')] })], 'friends');
    openSite('/reels');
    await shown();
    await userEvent.click(screen.getByRole('button', { name: 'Дӯстон' }));
    await waitFor(async () => expect(await source()).toBe('/api/media/v8'));
    expect(within(await shown()).getByText('Like монданд: dilnoza, farrukh')).toBeDefined();
  });
});

describe('moving and playing', () => {
  it('[015-AC5] keys, the wheel and a finger move by one reel, and there are no arrow buttons', async () => {
    serve([reelOf('1'), reelOf('2'), reelOf('3')]);
    openSite('/reels');
    const first = await shown();
    const column = first.parentElement!.parentElement!;
    expect(document.querySelector('.lucide-chevron-up, .lucide-chevron-down')).toBeNull();
    fireEvent.keyDown(document.body, { key: 'PageDown' });
    expect(await source()).toBe('/api/media/v2');
    fireEvent.keyDown(document.body, { key: 'ArrowUp' });
    expect(await source()).toBe('/api/media/v1');
    // One movement of a touchpad sends many events.
    for (let i = 0; i < 5; i += 1) fireEvent.wheel(column, { deltaY: 60 });
    expect(await source()).toBe('/api/media/v2');
    column.scrollTop = HEIGHT * 2; // a finger
    fireEvent.scroll(column);
    expect(await source()).toBe('/api/media/v3');
  });

  it('[015-AC6] only the reel on the screen plays, in a circle; the next one is ready', async () => {
    serve([reelOf('1'), reelOf('2'), reelOf('3')]);
    openSite('/reels');
    await shown();
    const videos = () => [...document.querySelectorAll('video')].map((video) => video.getAttribute('src'));
    expect(videos()).toEqual(['/api/media/v1', '/api/media/v2']);
    expect([...playing].map((video) => video.getAttribute('src'))).toEqual(['/api/media/v1']);
    expect([...playing][0]!.loop).toBe(true);
    fireEvent.keyDown(document.body, { key: 'ArrowDown' });
    await waitFor(() => expect([...playing].map((video) => video.getAttribute('src'))).toEqual(['/api/media/v2']));
  });

  it('[015-AC7] one press or Space stops and goes on', async () => {
    serve([reelOf('1')]);
    openSite('/reels');
    tap(await surface());
    await surface('Сар кардан');
    await waitFor(() => expect(playing.size).toBe(0)); // the player hears it just after the button
    fireEvent.keyDown(document.body, { key: ' ' });
    await surface('Таваққуф');
    await waitFor(() => expect(playing.size).toBe(1));
    expect(sent()).toEqual([]);
  });

  it('[015-AC8] begins without sound, and the choice stays for the next reel', async () => {
    serve([reelOf('1'), reelOf('2')]);
    openSite('/reels');
    await shown();
    expect([...playing][0]!.muted).toBe(true);
    await userEvent.click(within(await shown()).getByRole('button', { name: 'Овозро даргиронед' }));
    expect([...playing][0]!.muted).toBe(false);
    fireEvent.keyDown(document.body, { key: 'ArrowDown' });
    await waitFor(async () => expect(await source()).toBe('/api/media/v2'));
    expect([...playing][0]!.muted).toBe(false);
    fireEvent.keyDown(document.body, { key: 'ь', code: 'KeyM' });
    await waitFor(() => expect([...playing][0]!.muted).toBe(true));
  });

  it('[015-AC9] holding the edge is double speed, and it is not a press', async () => {
    serve([reelOf('1')]);
    openSite('/reels');
    const button = await surface();
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 400, height: 800 } as DOMRect);
    vi.useFakeTimers();
    fireEvent.pointerDown(button, { button: 0, clientX: 390 });
    act(() => { vi.advanceTimersByTime(400); });
    const player = [...playing][0]!;
    expect(player.playbackRate).toBe(2);
    fireEvent.pointerUp(button);
    fireEvent.click(button, { detail: 1 });
    act(() => { vi.advanceTimersByTime(400); });
    expect(player.playbackRate).toBe(1);
    expect(playing.size).toBe(1);
  });

  it('[015-AC10] the line of time moves the video', async () => {
    serve([reelOf('1')]);
    openSite('/reels');
    const player = (await shown()).querySelector('video')!;
    Object.defineProperty(player, 'duration', { value: 20, configurable: true });
    player.currentTime = 5;
    fireEvent.timeUpdate(player);
    const line = within(await shown()).getByRole<HTMLInputElement>('slider', { name: 'Вақти видео' });
    expect(line.value).toBe('5');
    fireEvent.change(line, { target: { value: '12' } });
    expect(player.currentTime).toBe(12);
  });

  it('[015-AC11] a broken video can be tried again, and the next reel works', async () => {
    serve([reelOf('1'), reelOf('2')]);
    openSite('/reels');
    fireEvent.error((await shown()).querySelector('video')!);
    expect(within(await shown()).getByRole('alert').textContent).toContain('Видео кушода нашуд');
    await userEvent.click(within(await shown()).getByRole('button', { name: 'Аз нав' }));
    expect(await source()).toBe('/api/media/v1');
    fireEvent.keyDown(document.body, { key: 'ArrowDown' });
    await waitFor(async () => expect(await source()).toBe('/api/media/v2'));
  });

  it('[015-AC11] a browser that forbids the start shows the button', async () => {
    HTMLMediaElement.prototype.play = vi.fn(() => Promise.reject(Object.assign(new Error(), { name: 'NotAllowedError' })));
    serve([reelOf('1')]);
    openSite('/reels');
    await surface('Сар кардан');
  });
});

describe('likes', () => {
  const heart = async (name: RegExp) => within(await shown()).findByRole('button', { name });

  it('[015-AC12] two presses like, show a heart and do not stop the video; two more never take the like away', async () => {
    serve([reelOf('1')]);
    server.answers['PUT /posts/1/like'] = () => {
      server.answers['GET /posts/1'] = () => Response.json({ post: reelOf('1', { viewer: { liked: true }, likes: 4 }).post });
      return noContent();
    };
    openSite('/reels');
    const button = await surface();
    tap(button);
    tap(button);
    expect((await shown()).querySelector('.animate-big-heart')).not.toBeNull();
    await waitFor(async () => expect((await shown()).querySelector('button[title$="(4)"]')).not.toBeNull());
    await waitFor(() => expect(sent()).toEqual(['PUT /posts/1/like']));
    await new Promise((resolve) => setTimeout(resolve, 350));
    tap(button);
    tap(button);
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(sent()).toEqual(['PUT /posts/1/like']);
    expect(playing.size).toBe(1);
  });

  it('[015-AC13] the heart changes at once, and an error brings the old number back', async () => {
    serve([reelOf('1')]);
    let answer: (response: Response) => void = () => {};
    server.answers['PUT /posts/1/like'] = () => new Promise((resolve) => { answer = resolve; });
    openSite('/reels');
    const names = async () => within(await shown()).getAllByRole('button').map((button) => button.getAttribute('aria-label'));
    const likeButton = (await shown()).querySelector<HTMLButtonElement>('button[title$="(3)"]')!;
    await userEvent.click(likeButton);
    expect((await names()).join()).toContain('(4)');
    answer(refuse(500, 'INTERNAL_ERROR'));
    expect(await within(await shown()).findByRole('alert')).toBeDefined();
    expect((await names()).join()).not.toContain('(4)');
  });

  it('[015-AC14] the number opens the people who have liked, with the follow button', async () => {
    serve([reelOf('1')]);
    server.answers['GET /posts/1/likes'] = () => Response.json({ items: [{ ...card('dilnoza'), followState: 'none' }, { ...card('anna'), id: anna.id, followState: 'none' }], nextCursor: null });
    openSite('/reels');
    await userEvent.click(await heart(/^Кӣ like монд/));
    const window = within(await screen.findByRole('dialog', { name: 'Like-ҳо' }));
    expect((await window.findByRole('link', { name: /dilnoza/ })).getAttribute('href')).toBe('/u/dilnoza');
    expect(window.getAllByRole('button', { name: /: / }).map((button) => button.getAttribute('aria-label'))).toHaveLength(1); // not beside myself
  });
});

describe('the other actions', () => {
  it('[015-AC15] comments open over the reel, and the same reel stays', async () => {
    serve([reelOf('1'), reelOf('2')]);
    openSite('/reels');
    await shown();
    fireEvent.keyDown(document.body, { key: 'ArrowDown' });
    await waitFor(async () => expect(await source()).toBe('/api/media/v2'));
    await userEvent.click((await shown()).querySelector<HTMLButtonElement>('button[title$="(2)"]')!);
    const dialog = await screen.findByRole('dialog');
    expect(dialog.querySelector('video')).toBeNull();
    expect(playing.size).toBe(1);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Пӯшидан' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await source()).toBe('/api/media/v2');
    expect(address()).toBe('/reels');
  });

  it('[015-AC16] repost, save, and the link of the reel', async () => {
    serve([reelOf('1')]);
    server.answers['PUT /posts/1/repost'] = noContent;
    server.answers['PUT /posts/1/save'] = noContent;
    const user = userEvent.setup();
    const copy = vi.spyOn(navigator.clipboard, 'writeText');
    openSite('/reels');
    const buttons = (await shown()).querySelectorAll<HTMLButtonElement>('button[title]');
    for (const icon of ['repeat', 'bookmark', 'send']) {
      await user.click([...buttons].find((button) => button.querySelector(`.lucide-${icon}`))!);
    }
    expect(sent()).toEqual(['PUT /posts/1/repost', 'PUT /posts/1/save']);
    const share = within(await screen.findByRole('dialog', { name: 'Мубодила' }));
    await user.click(share.getByRole('button', { name: 'Линкро нусха кардан' }));
    expect(copy).toHaveBeenCalledWith(`${window.location.origin}/reels/1`);
    expect(await share.findByText('Линк нусха шуд')).toBeDefined();
  });

  it('[011-AC14] the number of reposts and the check mark change at once', async () => {
    serve([reelOf('9')]);
    server.answers['PUT /posts/9/repost'] = () => new Promise(() => {}); // no answer, so the reel has its own number
    openSite('/reels');
    const button = (await shown()).querySelector('.lucide-repeat')!.closest('button')!;
    expect(button.textContent).toBe('1');
    expect(within(button).queryByTestId('reposted')).toBeNull();
    await userEvent.click(button);
    await waitFor(() => expect(button.textContent).toBe('2'));
    expect(within(button).getByTestId('reposted')).toBeDefined();
  });

  it('[015-AC16] my own reel cannot be reposted', async () => {
    serve([reelOf('1', { viewer: { isOwner: true, canRepost: false } })]);
    openSite('/reels');
    expect((await shown()).querySelector('.lucide-repeat')!.closest('button')!.disabled).toBe(true);
  });

  it('[015-AC17] following the author hides the button on all his reels', async () => {
    serve([reelOf('1'), reelOf('2'), reelOf('3', { author: 'anna', viewer: { isOwner: true } })]);
    server.answers['PUT /users/id-bobur/follow'] = () => Response.json({ followState: 'following' });
    openSite('/reels');
    const follow = async () => within(await shown()).queryByRole('button', { name: /: bobur$/ });
    await userEvent.click((await waitFor(async () => { const button = await follow(); expect(button).not.toBeNull(); return button; }))!);
    await waitFor(async () => expect(await follow()).toBeNull());
    fireEvent.keyDown(document.body, { key: 'ArrowDown' });
    await waitFor(async () => expect(await source()).toBe('/api/media/v2'));
    expect(await follow()).toBeNull();
    fireEvent.keyDown(document.body, { key: 'ArrowDown' });
    await waitFor(async () => expect(await source()).toBe('/api/media/v3'));
    expect(within(await shown()).queryByRole('button', { name: /: anna$/ })).toBeNull();
    expect(within(await shown()).getByRole('link', { name: /anna/ }).getAttribute('href')).toBe('/u/anna');
  });

  it('[015-AC18] a long text is short until a press, a hashtag is a link', async () => {
    serve([reelOf('1', { caption: `Субҳ #Душанбе ${'дароз '.repeat(30)}охир`, hashtags: ['душанбе'] })]);
    openSite('/reels');
    const reel = within(await shown());
    expect(reel.queryByText(/охир/)).toBeNull();
    expect(reel.getByRole('link', { name: '#Душанбе' }).getAttribute('href')).toBe(`/tags/${encodeURIComponent('душанбе')}`);
    await userEvent.click(reel.getByRole('button', { name: 'бештар' }));
    expect(reel.getByText(/охир/)).toBeDefined();
  });

  it.each([[true, 1], [false, 0]])('[015-AC19] "more": the post, and for the owner (%s) also edit and delete', async (isOwner, owners) => {
    serve([reelOf('1', { viewer: { isOwner } })]);
    openSite('/reels');
    await userEvent.click(within(await shown()).getByRole('button', { name: 'Бештар' }));
    const menu = within(await screen.findByRole('dialog', { name: 'Амалҳо' }));
    expect(menu.getByRole('link', { name: 'Саҳифаи постро кушодан' }).getAttribute('href')).toBe('/p/1');
    expect(menu.queryAllByRole('button', { name: 'Нест кардан' })).toHaveLength(owners);
  });
});

describe('the menu "more"', () => {
  const openMenu = async () => {
    await userEvent.click(within(await shown()).getByRole('button', { name: 'Бештар' }));
    return within(await screen.findByRole('dialog', { name: 'Амалҳо' }));
  };
  const down = () => fireEvent.keyDown(document.body, { key: 'ArrowDown' });

  it('[015-AC26] the original sound shows the author and his reels', async () => {
    serve([reelOf('1')]);
    server.answers['GET /users/bobur/reels'] = () => Response.json({ items: [reelOf('5').post], nextCursor: null });
    openSite('/reels');
    await userEvent.click((await openMenu()).getByRole('button', { name: /Овози аслӣ • bobur/ }));
    const panel = within(screen.getByRole('dialog', { name: 'Овози аслӣ' }));
    expect((await panel.findByRole('link', { name: /^Пост,/ })).getAttribute('href')).toBe('/reels/5');
    await userEvent.click(panel.getByRole('button', { name: 'Бозгашт' }));
    expect(screen.getByRole('dialog', { name: 'Амалҳо' })).toBeDefined();
  });

  it('[015-AC27] the speed stays for the next reel, and with auto scroll the end opens it', async () => {
    serve([reelOf('1'), reelOf('2')]);
    openSite('/reels');
    await userEvent.click((await openMenu()).getByRole('button', { name: 'Намоиш' }));
    const panel = within(screen.getByRole('dialog', { name: 'Намоиш' }));
    await userEvent.click(panel.getByRole('radio', { name: '1.5x' }));
    await userEvent.click(panel.getByRole('switch', { name: /Гузариши худкор/ }));
    const player = [...playing][0]!;
    expect(player.playbackRate).toBe(1.5);
    expect(player.loop).toBe(true); // the window is open: the reel stays
    await userEvent.click(panel.getByRole('button', { name: 'Пӯшидан' }));
    expect(player.loop).toBe(false);
    fireEvent.ended(player);
    await waitFor(async () => expect(await source()).toBe('/api/media/v2'));
    await waitFor(() => expect([...playing][0]!.playbackRate).toBe(1.5));
  });

  it('[015-AC28] says why I see the reel', async () => {
    serve([reelOf('1', { followState: 'following', likedBy: [card('dilnoza')] }), reelOf('2', { author: 'farrukh' })]);
    openSite('/reels');
    const reasons = async () => {
      await userEvent.click((await openMenu()).getByRole('button', { name: 'Чаро ин постро мебинед' }));
      const dialog = within(screen.getByRole('dialog'));
      const texts = dialog.getAllByRole('listitem').map((item) => item.textContent);
      await userEvent.click(dialog.getByRole('button', { name: 'Пӯшидан' }));
      return texts;
    };
    expect(await reasons()).toEqual(['Шумо ба bobur обуна ҳастед.', 'Онро обунаҳои шумо like карданд: dilnoza.']);
    down();
    await waitFor(async () => expect(await source()).toBe('/api/media/v2'));
    expect(await reasons()).toEqual([expect.stringContaining('Аккаунт кушода аст')]);
  });

  it('[015-AC29] "interested" brings similar reels forward, a second press takes it back', async () => {
    serve([reelOf('1', { hashtags: ['кӯҳ'] }), reelOf('2', { author: 'farrukh' }), reelOf('3', { author: 'dilnoza', hashtags: ['кӯҳ'] })]);
    openSite('/reels');
    await userEvent.click((await openMenu()).getByRole('button', { name: 'Ҷолиб аст' }));
    expect(await source()).toBe('/api/media/v1');
    expect((await openMenu()).getByRole('button', { name: 'Ҷолиб аст' }).getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(screen.getByRole('button', { name: 'Пӯшидан' }));
    down();
    await waitFor(async () => expect(await source()).toBe('/api/media/v3'));
    fireEvent.keyDown(document.body, { key: 'ArrowUp' });
    await waitFor(async () => expect(await source()).toBe('/api/media/v1'));
    await userEvent.click((await openMenu()).getByRole('button', { name: 'Ҷолиб аст' }));
    down();
    await waitFor(async () => expect(await source()).toBe('/api/media/v2'));
  });

  it('[015-AC30] "not interested" hides the reel, also at the next visit, moves similar ones back, and can be undone', async () => {
    serve([reelOf('1'), reelOf('2', { author: 'farrukh' }), reelOf('3', { author: 'farrukh' }), reelOf('4', { author: 'dilnoza' })]);
    openSite('/reels');
    await shown();
    down();
    await waitFor(async () => expect(await source()).toBe('/api/media/v2'));
    const hide = async () => userEvent.click((await openMenu()).getByRole('button', { name: 'Ҷолиб нест' }));
    await hide();
    await waitFor(async () => expect(await source()).toBe('/api/media/v4'));
    await userEvent.click(screen.getByRole('button', { name: 'Бекор кардан' }));
    await waitFor(async () => expect(await source()).toBe('/api/media/v2'));
    await hide();
    cleanup();
    openSite('/reels');
    const ids = [await source()];
    for (const id of ['4', '3']) {
      down();
      await waitFor(async () => expect(await source()).toBe(`/api/media/v${id}`));
      ids.push(await source());
    }
    expect(ids).toEqual(['/api/media/v1', '/api/media/v4', '/api/media/v3']);
    cleanup();
    server.answers['GET /reels/2'] = () => Response.json({ reel: reelOf('2', { author: 'farrukh' }) });
    openSite('/reels/2'); // the link still opens it
    expect(await source()).toBe('/api/media/v2');
  });

  it('[015-AC30] when everything is hidden, the page is empty; my own reel has no such buttons', async () => {
    serve([reelOf('1')]);
    openSite('/reels');
    await userEvent.click((await openMenu()).getByRole('button', { name: 'Ҷолиб нест' }));
    expect(await screen.findByText('Ҳоло reels нест')).toBeDefined();
    cleanup();
    serve([reelOf('7', { viewer: { isOwner: true } })]);
    openSite('/reels');
    expect((await openMenu()).queryByRole('button', { name: 'Ҷолиб нест' })).toBeNull();
  });
});

describe('the link and the profile', () => {
  it('[015-AC20] the reel of the link is first, then the others without it', async () => {
    serve([reelOf('1'), reelOf('2'), reelOf('3')]);
    server.answers['GET /reels/2'] = () => Response.json({ reel: reelOf('2') });
    openSite('/reels/2');
    expect(await source()).toBe('/api/media/v2');
    for (const id of ['1', '3']) {
      await waitFor(() => expect(document.querySelector('article[inert]')).not.toBeNull()); // its neighbour has come
      fireEvent.keyDown(document.body, { key: 'ArrowDown' });
      await waitFor(async () => expect(await source()).toBe(`/api/media/v${id}`));
    }
  });

  it('[015-AC20] the reel of the link is first also when it comes later than the list', async () => {
    serve([reelOf('1'), reelOf('2')]);
    let answer: (response: Response) => void = () => {};
    server.answers['GET /reels/2'] = () => new Promise((resolve) => { answer = resolve; });
    openSite('/reels/2');
    await screen.findByText('Reels бор мешавад');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('article')).toBeNull();
    answer(Response.json({ reel: reelOf('2') }));
    expect(await source()).toBe('/api/media/v2');
  });

  it('[015-AC20] a hidden or missing reel is "not available", another error can be tried again', async () => {
    server.answers['GET /reels/9'] = () => refuse(404, 'NOT_FOUND');
    openSite('/reels/9');
    expect(await screen.findByText('Саҳифа дастрас нест')).toBeDefined();
    cleanup();
    server.answers['GET /reels/9'] = noNetwork;
    openSite('/reels/9');
    expect(await screen.findByText('Reels бор нашуд')).toBeDefined();
  });

  it('[015-AC21] the tab "Reels" of another person opens the screen of reels, and there is no tab "liked"', async () => {
    server.answers['GET /users/bobur'] = () => Response.json({ profile: profileOf({ ...anna, id: '2', username: 'bobur' }, { isMe: false }) });
    server.answers['GET /users/bobur/reels'] = () => Response.json({ items: [reelOf('5').post], nextCursor: null });
    openSite('/u/bobur');
    await userEvent.click(await screen.findByRole('tab', { name: 'Reels' }));
    expect((await screen.findByRole('link', { name: /^Пост,/ })).getAttribute('href')).toBe('/reels/5');
    expect(screen.queryByRole('tab', { name: 'Писандида' })).toBeNull();
  });

  it('[015-AC22] my own profile has the reels I have liked', async () => {
    server.answers['GET /me/liked-reels'] = () => Response.json({ items: [reelOf('6').post], nextCursor: null });
    openSite('/u/anna');
    await userEvent.click(await screen.findByRole('tab', { name: 'Писандида' }));
    expect((await screen.findByRole('link', { name: /^Пост,/ })).getAttribute('href')).toBe('/reels/6');
  });

  it('[015-AC23] the suggestions are hidden on the page of reels', async () => {
    openSite('/reels');
    await screen.findByText('Ҳоло reels нест');
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('[015-AC25] a guest is sent to the login page', async () => {
    server.me = null;
    openSite('/reels/1');
    await waitFor(() => expect(address()).toBe('/login?next=%2Freels%2F1'));
  });
});

describe('sending a reel to people', () => {
  const person = (name: string) => ({ ...card(name), followState: 'following' });
  const window = () => within(screen.getByRole('dialog', { name: 'Мубодила' }));
  const pick = async (name: string) => userEvent.click(await window().findByRole('checkbox', { name: `Интихоб: ${name}` }));
  const bodiesTo = (name: string) => server.sent.filter(({ what }) => what === `POST /conversations/chat-id-${name}/messages`).map(({ body }) => body as Record<string, string>);
  const accept = (name: string) => { server.answers[`POST /conversations/chat-id-${name}/messages`] = () => Response.json({ message: messageOf('x') }, { status: 201 }); };

  async function openShare() {
    serve([reelOf('1')]);
    server.answers['GET /conversations'] = listOf([chatOf({ person: card('zarina') }), chatOf({ id: 'c2', person: null })]);
    server.answers['GET /users/anna/following'] = listOf([person('dilnoza'), person('zarina'), person('farrukh')]);
    server.answers['POST /conversations'] = () => {
      const { userId } = server.sent.at(-1)!.body as { userId: string };
      return Response.json({ conversation: chatOf({ id: `chat-${userId}` }) });
    };
    openSite('/reels');
    await userEvent.click(within(await shown()).getByRole('button', { name: 'Мубодила' }));
  }

  it('[015-AC31] shows the people of my chats, then those I follow, everyone once; a found person stays', async () => {
    server.answers['GET /search/people?q=som&limit=10'] = listOf([person('somon')]);
    await openShare();
    await window().findByRole('checkbox', { name: 'Интихоб: dilnoza' });
    const names = () => window().getAllByRole('checkbox').map((box) => box.getAttribute('aria-label')!.replace('Интихоб: ', ''));
    expect(names()).toEqual(['zarina', 'dilnoza', 'farrukh']);
    await userEvent.type(window().getByLabelText('Ҷустуҷӯи одам'), 'som');
    await pick('somon');
    expect(names()).toEqual(['somon']);
    await userEvent.clear(window().getByLabelText('Ҷустуҷӯи одам'));
    await waitFor(() => expect(names()).toEqual(['somon', 'zarina', 'dilnoza', 'farrukh']));
    expect(window().getByRole('checkbox', { name: 'Интихоб: somon' }).getAttribute('aria-checked')).toBe('true');
  });

  it('[015-AC31] the mouse wheel in the window does not move the reels', async () => {
    await openShare();
    const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 100 });
    screen.getByRole('dialog').dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it('[015-AC32] sends the reel and then the text to everyone I chose, closes the window and says so', async () => {
    await openShare();
    accept('zarina');
    accept('farrukh');
    await pick('zarina');
    await pick('dilnoza');
    await pick('farrukh');
    await pick('dilnoza'); // not to her
    await userEvent.type(window().getByLabelText('Паём нависед'), ' Бин! ');
    await userEvent.click(window().getByRole('button', { name: 'Фиристодан (2)' }));
    expect(await within(await shown()).findByText('Reel фиристода шуд')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    for (const name of ['zarina', 'farrukh']) {
      expect(bodiesTo(name)).toEqual([{ id: expect.any(String), postId: '1' }, { id: expect.any(String), text: 'Бин!' }]);
    }
    expect(bodiesTo('dilnoza')).toEqual([]);
  });

  it('[015-AC33] says who did not get it, and "again" goes only to them with the same messages', async () => {
    await openShare();
    accept('zarina');
    server.answers['POST /conversations/chat-id-dilnoza/messages'] = noNetwork;
    // A private account takes only one message before it accepts me.
    server.answers['POST /conversations/chat-id-farrukh/messages'] = () =>
      ('postId' in (server.sent.at(-1)!.body as object) ? Response.json({ message: messageOf('x') }, { status: 201 }) : refuse(403, 'WAIT_FOR_ACCEPT'));
    for (const name of ['zarina', 'dilnoza', 'farrukh']) await pick(name);
    await userEvent.type(window().getByLabelText('Паём нависед'), 'Бин!');
    await userEvent.click(window().getByRole('button', { name: 'Фиристодан (3)' }));
    const alert = await window().findByRole('alert');
    expect(alert.textContent).toContain('dilnoza: Сервер ҷавоб надод');
    expect(alert.textContent).toContain('farrukh: Reel расид, матн не. Аввал бояд');
    expect(alert.textContent).not.toContain('zarina');

    accept('dilnoza');
    accept('farrukh');
    await userEvent.click(window().getByRole('button', { name: 'Аз нав' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(bodiesTo('zarina')).toHaveLength(2);
    expect(new Set(bodiesTo('dilnoza').map(({ id }) => id)).size).toBe(2);
    expect(new Set(bodiesTo('farrukh').map(({ id }) => id)).size).toBe(2);
  });
});
