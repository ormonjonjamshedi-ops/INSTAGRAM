import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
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

const photo = (id: string) => ({ id, kind: 'IMAGE' as const, url: `/api/media/${id}`, width: 100, height: 80 });
const postOf = (id: string, saved: boolean): PostView => ({
  id, author: { id: '2', username: 'bobur', fullName: 'Bobur Aliev', avatarUrl: null },
  caption: '', hashtags: [], media: [photo(`photo-${id}`)],
  createdAt: '2026-12-24T10:00:00.000Z', editedAt: null, counts: { likes: 0, comments: 0, reposts: 0 },
  viewer: { liked: false, saved, reposted: false, canRepost: true, isOwner: false },
});
const main = () => within(screen.getByRole('main'));
const noContent = () => new Response(null, { status: 204 });
const sent = () => server.sent.map((request) => request.what);

/** The server remembers whether post 7 is saved. */
function rememberSaves(isSaved = false) {
  const state = { isSaved };
  const page = () => ({ items: state.isSaved ? [postOf('7', true)] : [], nextCursor: null });
  server.answers['GET /posts/7'] = () => Response.json({ post: postOf('7', state.isSaved) });
  server.answers['GET /me/saved'] = () => Response.json(page());
  server.answers['PUT /posts/7/save'] = () => { state.isSaved = true; return noContent(); };
  server.answers['DELETE /posts/7/save'] = () => { state.isSaved = false; return noContent(); };
}

describe('the save button', () => {
  const save = () => screen.findByRole('button', { name: 'Захира кардан' });
  const unsave = () => screen.findByRole('button', { name: 'Аз захира гирифтан' });

  it('[010-AC15] saves, and a second press takes the post out', async () => {
    rememberSaves();
    openSite('/p/7');
    await userEvent.click(await save());
    await userEvent.click(await unsave());
    await save();
    expect(sent()).toEqual(['PUT /posts/7/save', 'DELETE /posts/7/save']);
  });

  it('[010-AC14] [010-AC15] a post that I may not see without the save becomes unavailable', async () => {
    rememberSaves(true);
    openSite('/p/7');
    const button = await unsave();
    server.answers['GET /posts/7'] = () => refuse(404, 'NOT_FOUND');
    await userEvent.click(button);
    expect(await screen.findByText('Саҳифа дастрас нест')).toBeDefined();
  });

  it('[010-AC16] an error keeps the old state, and a second try works', async () => {
    rememberSaves();
    const works = server.answers['PUT /posts/7/save']!;
    server.answers['PUT /posts/7/save'] = noNetwork;
    openSite('/p/7');
    await userEvent.click(await save());
    expect((await screen.findByRole('alert')).textContent).toBe('Нашуд. Аз нав кӯшиш кунед.');
    server.answers['PUT /posts/7/save'] = works;
    await userEvent.click(await save());
    await unsave();
    expect(main().queryByRole('alert')).toBeNull();
  });

  it('[010-AC16] a second press before the answer sends nothing', async () => {
    rememberSaves();
    let answer: (response: Response) => void = () => {};
    server.answers['PUT /posts/7/save'] = () => new Promise((resolve) => { answer = resolve; });
    openSite('/p/7');
    const button = await save();
    button.click();
    button.click(); // at the same moment
    await waitFor(() => expect(sent()).toHaveLength(1));
    await userEvent.click(button);
    expect(sent()).toEqual(['PUT /posts/7/save']);
    server.answers['GET /posts/7'] = () => Response.json({ post: postOf('7', true) });
    answer(noContent());
    await unsave();
  });
});
