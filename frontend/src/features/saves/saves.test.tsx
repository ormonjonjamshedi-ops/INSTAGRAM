import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { anna, noNetwork, profileOf, refuse, startFakeServer } from '../../test/fake-server';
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

describe('the tab "Saved"', () => {
  const openTab = async () => userEvent.click(await screen.findByRole('tab', { name: 'Захирашуда' }));
  const links = () => main().getAllByRole('link', { name: /^Пост,/ }).map((link) => link.getAttribute('href'));

  it('[010-AC6] three columns in the order of the server, ten at a time', async () => {
    const ids = Array.from({ length: 11 }, (_, i) => String(i + 1));
    server.answers['GET /me/saved?limit=10'] = () => Response.json({ items: ids.slice(0, 10).map((id) => postOf(id, true)), nextCursor: 'next' });
    server.answers['GET /me/saved?limit=10&cursor=next'] = () => Response.json({ items: [postOf('11', true)], nextCursor: null });
    openSite('/u/anna');
    await openTab();
    await screen.findAllByRole('link', { name: /^Пост,/ });
    expect(links()).toEqual(ids.slice(0, 10).map((id) => `/p/${id}`));
    expect(main().getByRole('tabpanel').querySelector('ul')?.className).toContain('grid-cols-3');
    await userEvent.click(main().getByRole('button', { name: 'Боз нишон деҳ' }));
    await waitFor(() => expect(links()).toHaveLength(11));
    expect(main().queryByRole('button', { name: 'Боз нишон деҳ' })).toBeNull();
  });

  it('[010-AC7] another person has no such tab, and nothing is asked', async () => {
    const asked = vi.fn(() => refuse(404, 'NOT_FOUND'));
    server.answers['GET /me/saved'] = asked;
    server.answers['GET /users/bobur'] = () => Response.json({ profile: profileOf({ ...anna, id: '2', username: 'bobur' }, { isMe: false }) });
    openSite('/u/bobur');
    await screen.findByRole('tab', { name: 'Постҳо' });
    expect(screen.queryByRole('tab', { name: 'Захирашуда' })).toBeNull();
    expect(asked).not.toHaveBeenCalled();
  });

  it('[010-AC9] empty, loading, error with a retry', async () => {
    let answer: (response: Response) => void = () => {};
    server.answers['GET /me/saved'] = () => new Promise((resolve) => { answer = resolve; });
    openSite('/u/anna');
    await openTab();
    expect(await screen.findByText('Постҳо бор мешаванд')).toBeDefined();
    answer(refuse(500, 'INTERNAL_ERROR'));
    expect(await screen.findByText('Постҳо бор нашуданд')).toBeDefined();
    server.answers['GET /me/saved'] = () => Response.json({ items: [], nextCursor: null });
    await userEvent.click(main().getByRole('button', { name: 'Аз нав' }));
    expect(await screen.findByText('Ҳоло захира нест')).toBeDefined();
  });

  it.each([
    ['tg', 'Захира кардан', 'Захирашуда', 'Ҳоло захира нест'],
    ['ru', 'Сохранить', 'Сохранённое', 'Пока ничего не сохранено'],
    ['en', 'Save', 'Saved', 'Nothing saved yet'],
  ])('[010-AC17] the button and the empty tab in %s', async (language, save, tab, empty) => {
    rememberSaves();
    localStorage.setItem('lahza.lang', language);
    openSite('/p/7');
    expect(await screen.findByRole('button', { name: save })).toBeDefined();
    cleanup();
    openSite('/u/anna');
    await userEvent.click(await screen.findByRole('tab', { name: tab }));
    expect(await screen.findByText(empty)).toBeDefined();
  });
});
