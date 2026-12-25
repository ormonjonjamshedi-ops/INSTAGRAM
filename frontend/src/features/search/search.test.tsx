import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { noNetwork, startFakeServer } from '../../test/fake-server';
import { openSite } from '../../test/open-site';
import type { Person } from '../follow/api';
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

const person = (username: string, followState: Person['followState'] = 'none'): Person =>
  ({ id: username === 'anna' ? '1' : username, username, fullName: `Name ${username}`, avatarUrl: null, followState });
const post = (id: string): PostView => ({
  id, author: { id: '2', username: 'bobur', fullName: 'Bobur Aliev', avatarUrl: null },
  caption: '', hashtags: [], media: [{ id: `photo-${id}`, kind: 'IMAGE', url: `/api/media/photo-${id}`, width: 100, height: 80 }],
  createdAt: '2026-12-24T10:00:00.000Z', editedAt: null, counts: { likes: 0, comments: 0, reposts: 0 },
  viewer: { liked: false, saved: false, reposted: false, canRepost: true, isOwner: false },
});
const list = (items: unknown[], nextCursor: string | null = null) => () => Response.json({ items, nextCursor });
const main = () => within(screen.getByRole('main'));
const field = () => screen.findByRole<HTMLInputElement>('searchbox', { name: 'Ҷустуҷӯ' });
const part = (name: string) => screen.findByRole('region', { name });
const links = () => main().getAllByRole('link').map((link) => decodeURIComponent(link.getAttribute('href')!));

describe('the page of search', () => {
  it('[014-AC9] an empty field shows the popular posts in the order of the server', async () => {
    server.answers['GET /search/explore'] = list([post('7'), post('3')]);
    openSite('/search');
    await waitFor(() => expect(links()).toEqual(['/p/7', '/p/3']));
    expect(screen.queryByRole('region', { name: 'Одамон' })).toBeNull();
  });

  it('[014-AC1] [014-AC3] shows people with a follow button, but not beside me', async () => {
    server.answers['GET /search/people'] = list([person('anna'), person('bobur', 'requested')]);
    openSite('/search');
    await userEvent.type(await field(), 'b');
    const people = within(await part('Одамон'));
    expect((await people.findByRole('link', { name: /bobur/ })).getAttribute('href')).toBe('/u/bobur');
    expect(people.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Дархост фиристода шуд: bobur']);
  });

  it('[014-AC3] a follow changes the button in the results', async () => {
    server.answers['GET /search/people'] = list([person('bobur')]);
    server.answers['PUT /users/bobur/follow'] = () => Response.json({ followState: 'following' });
    openSite('/search?q=b');
    await userEvent.click(await screen.findByRole('button', { name: 'Обуна шудан: bobur' }));
    expect(await screen.findByRole('button', { name: /^(?!Обуна шудан).*: bobur$/ })).toBeDefined();
  });

  it('[014-AC2] the next people come with the button', async () => {
    server.answers['GET /search/people?q=b&limit=10'] = list([person('bobur')], 'next');
    server.answers['GET /search/people?q=b&limit=10&cursor=next'] = list([person('a_b')]);
    openSite('/search?q=b');
    await userEvent.click(await screen.findByRole('button', { name: 'Боз нишон деҳ' }));
    await waitFor(() => expect(links()).toEqual(['/u/bobur', '/u/a_b']));
  });

  it('[014-AC6] shows hashtags with the number of posts, # means tags only', async () => {
    server.answers['GET /search/tags'] = list([{ name: 'кӯҳ', posts: 2 }]);
    server.answers['GET /search/people'] = list([person('bobur')]);
    openSite('/search');
    await userEvent.type(await field(), 'кӯҳ');
    const tag = await within(await part('Hashtag')).findByRole('link', { name: /#кӯҳ/ });
    expect(decodeURIComponent(tag.getAttribute('href')!)).toBe('/tags/кӯҳ');
    expect(tag.textContent).toContain('2');
    await part('Одамон');

    await userEvent.type(await field(), '{Home}#');
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Одамон' })).toBeNull());
    await part('Hashtag');
  });

  it('[014-AC6] # alone is not a search yet', async () => {
    openSite(`/search?q=${encodeURIComponent('#')}`);
    await field();
    expect(await main().findByText('Ҳоло пост нест')).toBeDefined();
  });

  it('[014-AC11] one request after the last letter', async () => {
    const asked = vi.fn();
    for (const text of ['b', 'bo', 'bob']) {
      server.answers[`GET /search/people?q=${text}&limit=10`] = () => {
        asked(text);
        return list([person('bobur')])();
      };
    }
    openSite('/search');
    await userEvent.type(await field(), 'bob');
    await screen.findByRole('link', { name: /bobur/ });
    expect(asked.mock.calls).toEqual([['bob']]);
  });

  it('[014-AC11] an old answer is not shown', async () => {
    let answerOld = () => {};
    server.answers['GET /search/people?q=a&limit=10'] = () =>
      new Promise((resolve) => { answerOld = () => resolve(list([person('old')])()); });
    server.answers['GET /search/people?q=ab&limit=10'] = list([person('fresh')]);
    openSite('/search?q=a');
    await userEvent.type(await field(), 'b');
    await screen.findByRole('link', { name: /fresh/ });
    await act(async () => answerOld());
    expect(links()).toEqual(['/u/fresh']);
  });

  it('[014-AC12] the text stays in the address', async () => {
    openSite('/search');
    await userEvent.type(await field(), ' кӯҳ ');
    await waitFor(() => expect(new URLSearchParams(window.location.search).get('q')).toBe('кӯҳ'));
    expect((await field()).value).toBe(' кӯҳ '); // the field does not change under the fingers
    await userEvent.clear(await field());
    await waitFor(() => expect(window.location.search).toBe(''));
  });

  it('[014-AC12] an address with a text opens its results, the menu opens an empty search', async () => {
    server.answers['GET /search/people'] = list([person('bobur')]);
    openSite('/search?q=bob');
    await screen.findByRole('link', { name: /bobur/ });
    expect((await field()).value).toBe('bob');
    await userEvent.click(screen.getAllByRole('link', { name: 'Ҷустуҷӯ' })[0]!);
    await waitFor(async () => expect((await field()).value).toBe(''));
    expect(await main().findByText('Ҳоло пост нест')).toBeDefined();
  });

  it('[014-AC13] loading, empty, error with a retry', async () => {
    let answer = () => {};
    server.answers['GET /search/tags'] = () => new Promise((resolve) => { answer = () => resolve(list([])()); });
    server.answers['GET /search/people'] = noNetwork;
    openSite('/search?q=b');
    const [people, tags] = [within(await part('Одамон')), within(await part('Hashtag'))];
    expect(tags.getByRole('status')).toBeDefined();
    await act(async () => answer());
    expect(await tags.findByText('Hashtag ёфт нашуд')).toBeDefined();

    await people.findByRole('alert');
    server.answers['GET /search/people'] = list([]);
    await userEvent.click(people.getByRole('button', { name: 'Аз нав' }));
    expect(await people.findByText('Одам ёфт нашуд')).toBeDefined();
  });

  it('[014-AC13] the hashtags have their own retry', async () => {
    server.answers['GET /search/tags'] = noNetwork;
    openSite('/search?q=b');
    const tags = within(await part('Hashtag'));
    await tags.findByRole('alert');
    server.answers['GET /search/tags'] = list([{ name: 'baby', posts: 1 }]);
    await userEvent.click(tags.getByRole('button', { name: 'Аз нав' }));
    expect(await tags.findByRole('link', { name: /#baby/ })).toBeDefined();
  });

  it('[014-AC16] speaks the language of the person', async () => {
    localStorage.setItem('lahza.lang', 'ru');
    openSite('/search?q=b');
    expect(await screen.findByRole('region', { name: 'Люди' })).toBeDefined();
    expect(await screen.findByText('Хештеги не найдены')).toBeDefined();
  });

  it('[014-AC15] the field takes at most 100 characters', async () => {
    openSite('/search');
    expect((await field()).maxLength).toBe(100);
  });
});

describe('the page of a hashtag', () => {
  const path = `GET /search/tags/${encodeURIComponent('кӯҳ')}/posts`;

  it('[014-AC7] shows the name and the posts', async () => {
    server.answers[path] = list([post('7'), post('3')]);
    openSite('/tags/кӯҳ');
    expect(await screen.findByRole('heading', { name: '#кӯҳ' })).toBeDefined();
    await waitFor(() => expect(links()).toEqual(['/p/7', '/p/3']));
  });

  it('[014-AC13] empty, error with a retry', async () => {
    server.answers[path] = noNetwork;
    openSite('/tags/кӯҳ');
    await screen.findByRole('alert');
    server.answers[path] = list([]);
    await userEvent.click(main().getByRole('button', { name: 'Аз нав' }));
    expect(await main().findByText('Бо ин hashtag пост нест')).toBeDefined();
  });
});
