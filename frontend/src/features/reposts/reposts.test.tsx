import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { startFakeServer } from '../../test/fake-server';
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

const postOf = (viewer: Partial<PostView['viewer']> = {}): PostView => ({
  id: '7', author: { id: '2', username: 'bobur', fullName: 'Bobur Aliev', avatarUrl: null },
  caption: '', hashtags: [], media: [{ id: 'photo', kind: 'IMAGE', url: '/api/media/photo', width: 100, height: 80 }],
  createdAt: '2026-12-24T10:00:00.000Z', editedAt: null, counts: { likes: 0, comments: 0, reposts: 0 },
  viewer: { liked: false, saved: false, reposted: false, canRepost: true, isOwner: false, ...viewer },
});
const noContent = () => new Response(null, { status: 204 });
const sent = () => server.sent.map((request) => request.what);
const repost = () => screen.findByRole('button', { name: /^Репост кардан/ });
const cancel = () => screen.findByRole('button', { name: /^Репостро бекор кардан/ });

/** Сервер помнит, сделан ли репост поста 7. */
function rememberReposts(reposted = false, canRepost = true) {
  const state = { reposted };
  server.answers['GET /posts/7'] = () => Response.json({ post: postOf({ reposted: state.reposted, canRepost }) });
  server.answers['GET /users/anna/reposts'] = () => Response.json({ items: state.reposted ? [postOf({ reposted: true })] : [], nextCursor: null });
  server.answers['PUT /posts/7/repost'] = () => { state.reposted = true; return noContent(); };
  server.answers['DELETE /posts/7/repost'] = () => { state.reposted = false; return noContent(); };
  return state;
}

describe('the repost button', () => {
  it('[011-AC14] shows the number, and a check mark when the repost is made', async () => {
    server.answers['GET /feed'] = () => Response.json({
      items: [{ key: '8', section: 'suggested', repostedBy: null, post: { ...postOf(), id: '8', counts: { likes: 0, comments: 0, reposts: 426 } } }],
      nextCursor: null,
    });
    server.answers['PUT /posts/8/repost'] = () => new Promise(() => {}); // ответа нет, поэтому у поста свой номер
    openSite('/');
    const button = await screen.findByRole('button', { name: 'Репост кардан (426)' });
    expect(button.textContent).toBe('426');
    expect(within(button).queryByTestId('reposted')).toBeNull();
    await userEvent.click(button);
    const made = await screen.findByRole('button', { name: 'Репостро бекор кардан (427)' });
    expect(made.textContent).toBe('427');
    expect(within(made).getByTestId('reposted')).toBeDefined();
  });

  it('[011-AC13] makes a repost, and a second press cancels it', async () => {
    rememberReposts();
    openSite('/p/7');
    expect((await repost()).getAttribute('aria-pressed')).toBe('false');
    await userEvent.click(await repost());
    expect((await cancel()).getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(await cancel());
    await repost();
    expect(sent()).toEqual(['PUT /posts/7/repost', 'DELETE /posts/7/repost']);
  });

  it('[011-AC13] the feed is asked again', async () => {
    const state = rememberReposts();
    server.answers['GET /feed'] = () => Response.json({
      items: [{ key: '7', section: state.reposted ? 'following' : 'suggested', post: postOf({ reposted: state.reposted }),
        repostedBy: state.reposted ? { id: '1', username: 'anna', fullName: 'Anna', avatarUrl: null } : null }],
      nextCursor: null,
    });
    openSite('/');
    await userEvent.click(await repost());
    expect(await screen.findByText('anna репост кард')).toBeDefined();
  });

  it('[011-AC14] the button is off for my post and a private one', async () => {
    rememberReposts(false, false);
    openSite('/p/7');
    const button = await screen.findByRole('button', { name: /^Репост мумкин нест/ });
    expect(button).toHaveProperty('disabled', true);
    await userEvent.click(button);
    expect(sent()).toEqual([]);
  });

  it('[011-AC14] an old repost of a private account can be cancelled', async () => {
    rememberReposts(true, false);
    openSite('/p/7');
    await userEvent.click(await cancel());
    await screen.findByRole('button', { name: /^Репост мумкин нест/ });
    expect(sent()).toEqual(['DELETE /posts/7/repost']);
  });

  it('[011-AC15] an error brings the old state back', async () => {
    rememberReposts();
    let fail: () => void = () => {};
    server.answers['PUT /posts/7/repost'] = () => new Promise((_, reject) => { fail = () => reject(new TypeError('no network')); });
    openSite('/p/7');
    await userEvent.click(await repost());
    await screen.findByRole('button', { name: 'Репостро бекор кардан (1)' });
    fail();
    expect((await screen.findByRole('alert')).textContent).toBe('Нашуд. Аз нав кӯшиш кунед.');
    await screen.findByRole('button', { name: 'Репост кардан (0)' });
  });

  it('[011-AC15] two fast presses go one after another, the last one wins', async () => {
    const state = rememberReposts();
    const works = server.answers['PUT /posts/7/repost']!;
    let answer: () => void = () => {};
    server.answers['PUT /posts/7/repost'] = () => new Promise((resolve) => { answer = () => resolve(works() as Response); });
    openSite('/p/7');
    await userEvent.click(await repost());
    await userEvent.click(await cancel()); // ответа ещё нет
    await repost();
    expect(sent()).toEqual(['PUT /posts/7/repost']);
    answer();
    await waitFor(() => expect(sent()).toEqual(['PUT /posts/7/repost', 'DELETE /posts/7/repost']));
    await waitFor(() => expect(state.reposted).toBe(false));
    await repost();
  });
});

describe('the tab of reposts', () => {
  it('[011-AC11] shows the posts with the name of the author', async () => {
    rememberReposts(true);
    openSite('/u/anna');
    await userEvent.click(await screen.findByRole('tab', { name: 'Репостҳо' }));
    const panel = within(screen.getByRole('tabpanel', { name: 'Репостҳо' }));
    const tile = await panel.findByRole('link');
    expect(tile.getAttribute('href')).toBe('/p/7');
    expect(within(tile).getByText('bobur')).toBeDefined();
  });
});
