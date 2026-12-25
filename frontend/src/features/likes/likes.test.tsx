import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { openSite } from '../../test/open-site';
import type { PostView } from '../post/api';

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const postOf = (liked: boolean, likes: number): PostView => ({
  id: '7', author: { id: '2', username: 'bobur', fullName: 'Bobur Aliev', avatarUrl: null },
  caption: '', hashtags: [], media: [{ id: 'photo', kind: 'IMAGE', url: '/api/media/photo', width: 100, height: 80 }],
  createdAt: '2026-12-24T10:00:00.000Z', editedAt: null, counts: { likes, comments: 5, reposts: 0 },
  viewer: { liked, saved: false, reposted: false, canRepost: true, isOwner: false },
});
const noContent = () => new Response(null, { status: 204 });
const sent = () => server.sent.map((request) => request.what);
const like = (number: number) => screen.findByRole('button', { name: `Like мондан (${number})` });
const unlike = (number: number) => screen.findByRole('button', { name: `Like-ро гирифтан (${number})` });

/** Сервер помнит, поставлен ли like. Ещё двое поставили like раньше. */
function rememberLikes() {
  const state = { liked: false, asked: 0 };
  server.answers['GET /posts/7'] = () => {
    state.asked += 1;
    return Response.json({ post: postOf(state.liked, state.liked ? 3 : 2) });
  };
  server.answers['PUT /posts/7/like'] = () => { state.liked = true; return noContent(); };
  server.answers['DELETE /posts/7/like'] = () => { state.liked = false; return noContent(); };
  return state;
}

describe('the buttons under a post', () => {
  it('[008-AC9] the row has like, comment, share and save with numbers', async () => {
    rememberLikes();
    openSite('/p/7');
    expect((await like(2)).textContent).toBe('2');
    expect(screen.getByRole('link', { name: 'Комментҳо (5)' }).textContent).toBe('5');
    expect(screen.getByRole('button', { name: 'Мубодила' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Захира кардан' })).toBeDefined();
  });

  it('[008-AC12] the comment button leads to the comments', async () => {
    rememberLikes();
    openSite('/p/7');
    const link = await screen.findByRole('link', { name: 'Комментҳо (5)' });
    expect(link.getAttribute('href')).toBe('/p/7#comments');
    expect(document.getElementById('comments')).not.toBeNull();
  });

  it('[008-AC12] a post opened from the feed goes down to the comments when it has loaded', async () => {
    rememberLikes();
    // jsdom has no scrolling. We remember what stood on the page at that moment.
    const seen: string[] = [];
    Element.prototype.scrollIntoView = function scroll() { seen.push(`${this.id}: ${this.textContent}`); };
    openSite('/p/7#comments');
    await screen.findByText('Ҳоло коммент нест');
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatch(/^comments: .*Ҳоло коммент нест/);
  });
});

describe('the like button', () => {
  it('[008-AC10] the heart and the number change, the server is asked again', async () => {
    const state = rememberLikes();
    openSite('/p/7');
    await userEvent.click(await like(2));
    await userEvent.click(await unlike(3));
    await like(2);
    expect(sent()).toEqual(['PUT /posts/7/like', 'DELETE /posts/7/like']);
    await waitFor(() => expect(state.asked).toBe(3));
  });

  it('[008-AC10] a pressed heart is full and red, the number is not, and it moves only after a press', async () => {
    rememberLikes();
    openSite('/p/7');
    const heart = (button: HTMLElement) => button.querySelector('svg')!.getAttribute('class')!.split(' ');
    const before = await like(2);
    expect(heart(before)).not.toContain('text-like');
    expect(heart(before)).not.toContain('fill-current');
    expect(heart(before)).not.toContain('motion-safe:animate-like'); // not when the page opens
    await userEvent.click(before);
    const after = await unlike(3);
    expect(heart(after)).toEqual(expect.arrayContaining(['text-like', 'fill-current', 'motion-safe:animate-like']));
    expect(after.className).not.toContain('text-like');
  });

  it('[008-AC11] an error keeps the old state, and a second try works', async () => {
    rememberLikes();
    const works = server.answers['PUT /posts/7/like']!;
    server.answers['PUT /posts/7/like'] = noNetwork;
    openSite('/p/7');
    await userEvent.click(await like(2));
    expect((await screen.findByRole('alert')).textContent).toBe('Нашуд. Аз нав кӯшиш кунед.');
    server.answers['PUT /posts/7/like'] = works;
    await userEvent.click(await like(2));
    await unlike(3);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('[008-AC11] a post that may only be viewed says so', async () => {
    rememberLikes();
    server.answers['PUT /posts/7/like'] = () => refuse(403, 'FORBIDDEN');
    openSite('/p/7');
    await userEvent.click(await like(2));
    expect((await screen.findByRole('alert')).textContent).toBe('Ин постро танҳо дидан мумкин аст.');
    await like(2);
  });

  it('[008-AC10] the heart changes before the answer, and the last press wins', async () => {
    const state = rememberLikes();
    const answers: (() => void)[] = [];
    for (const what of ['PUT /posts/7/like', 'DELETE /posts/7/like']) {
      const works = server.answers[what]!;
      server.answers[what] = () => new Promise((resolve) => { answers.push(() => resolve(works() as Response)); });
    }
    openSite('/p/7');
    await userEvent.click(await like(2));
    await userEvent.click(await unlike(3)); // ответа ещё нет
    await like(2);
    expect(sent()).toEqual(['PUT /posts/7/like']); // запросы идут по одному
    answers[0]!();
    await waitFor(() => expect(sent()).toEqual(['PUT /posts/7/like', 'DELETE /posts/7/like']));
    answers[1]!();
    await waitFor(() => expect(state.asked).toBe(2));
    expect(state.liked).toBe(false);
    await like(2);
  });

  it('[008-AC10] three fast presses leave the like and send one request', async () => {
    const state = rememberLikes();
    const works = server.answers['PUT /posts/7/like']!;
    let answer: () => void = () => {};
    server.answers['PUT /posts/7/like'] = () => new Promise((resolve) => { answer = () => resolve(works() as Response); });
    openSite('/p/7');
    await userEvent.click(await like(2));
    await userEvent.click(await unlike(3));
    await userEvent.click(await like(2));
    answer();
    await waitFor(() => expect(state.asked).toBe(2));
    expect(sent()).toEqual(['PUT /posts/7/like']);
    await unlike(3);
  });
});
