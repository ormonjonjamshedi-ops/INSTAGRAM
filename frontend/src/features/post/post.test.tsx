import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { anna, noNetwork, profileOf, refuse, startFakeServer } from '../../test/fake-server';
import { address, openSite } from '../../test/open-site';
import type { PostView } from './api';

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
const video = (id: string) => ({ ...photo(id), kind: 'VIDEO' as const });

/** A post of Bobur, as the server shows it to Anna. */
const postOf = (changes: Partial<PostView> = {}): PostView => ({
  id: '7', author: { id: '2', username: 'bobur', fullName: 'Bobur Aliev', avatarUrl: '/api/media/face' },
  caption: 'Салом\nдунё #субҳ', hashtags: ['субҳ'], media: [photo('a')],
  createdAt: new Date(2026, 11, 24, 22, 50).toISOString(), editedAt: null,
  counts: { likes: 0, comments: 0, reposts: 0 },
  viewer: { liked: false, saved: false, reposted: false, canRepost: true, isOwner: false }, ...changes,
});
const mine = (): PostView => {
  const post = postOf();
  return { ...post, author: { ...post.author, id: '1', username: 'anna' }, viewer: { ...post.viewer, canRepost: false, isOwner: true } };
};
const give = (post: PostView) => { server.answers[`GET /posts/${post.id}`] = () => Response.json({ post }); };
const main = () => within(screen.getByRole('main'));
const button = (name: string) => main().queryByRole('button', { name });

async function openPost(post = postOf()) {
  give(post);
  openSite(`/p/${post.id}`);
  await screen.findByRole('article');
}

describe('the page of a post', () => {
  it('[005-AC5] shows the author, the date, the text with its lines and the file', async () => {
    await openPost();
    const author = main().getByRole('link', { name: 'bobur' });
    expect(author.getAttribute('href')).toBe('/u/bobur');
    expect(author.querySelector('img')?.getAttribute('src')).toBe('/api/media/face');
    expect(main().getByText('24.12.2026, 22:50')).toBeDefined();
    const text = main().getByText(/Салом\s+дунё #субҳ/);
    expect(text.textContent).toBe('Салом\nдунё #субҳ');
    expect(text.className).toContain('whitespace-pre-line');
    expect(main().getByRole('img', { name: 'Сурати 1 аз 1' }).getAttribute('src')).toBe('/api/media/a');
  });

  it('[005-AC6] a post that is hidden or missing gives the unavailable page', async () => {
    openSite('/p/nothing');
    expect(await screen.findByText('Саҳифа дастрас нест')).toBeDefined();
    expect(screen.queryByRole('article')).toBeNull();
  });

  it('[005-AC7] a guest logs in and sees the same post', async () => {
    server.me = null;
    give(postOf());
    openSite('/p/7');
    await waitFor(() => expect(address()).toBe('/login?next=%2Fp%2F7'));
    server.answers['POST /auth/login'] = () => {
      server.me = anna;
      return Response.json({ user: anna });
    };
    await userEvent.type(await screen.findByLabelText('Email'), 'anna@example.com');
    await userEvent.type(screen.getByLabelText('Парол'), 'first-password');
    await userEvent.click(screen.getByRole('button', { name: 'Даромадан' }));
    expect(await screen.findByRole('article')).toBeDefined();
    expect(address()).toBe('/p/7');
  });

  it('[005-AC9] waiting and no answer are explained, "again" works', async () => {
    let answer: (response: Response) => void = () => {};
    server.answers['GET /posts/7'] = () => new Promise((resolve) => { answer = resolve; });
    openSite('/p/7');
    expect(await screen.findByText('Пост бор мешавад')).toBeDefined();
    answer(refuse(500, 'INTERNAL_ERROR'));
    expect(await screen.findByText('Пост бор нашуд')).toBeDefined();
    expect(screen.queryByText('Саҳифа дастрас нест')).toBeNull();
    give(postOf());
    await userEvent.click(button('Аз нав')!);
    expect(await screen.findByRole('article')).toBeDefined();
  });
});

describe('several files', () => {
  const many = () => postOf({ media: [photo('a'), video('b'), photo('c')] });
  /** The address of the only file on the screen. */
  const shown = () => {
    const files = [...main().getByRole('group', { name: 'Файлҳои пост' }).querySelectorAll('img, video')];
    expect(files).toHaveLength(1);
    return files[0]!.getAttribute('src');
  };
  const frame = () => main().getByRole('group', { name: 'Файлҳои пост' });

  it('[005-AC8] buttons: one file at a time, no button before the first and after the last', async () => {
    await openPost(many());
    expect(shown()).toBe('/api/media/a');
    expect(main().getByText('1 аз 3')).toBeDefined();
    expect(button('Файли пеш')).toBeNull();
    await userEvent.click(button('Файли баъд')!);
    expect(shown()).toBe('/api/media/b'); // the video is alone here, with its own controls
    expect(frame().querySelector('video')?.controls).toBe(true);
    await userEvent.click(button('Файли баъд')!);
    expect(shown()).toBe('/api/media/c'); // the video has left the page, so it does not play any more
    expect(main().getByText('3 аз 3')).toBeDefined();
    expect(button('Файли баъд')).toBeNull();
    await userEvent.click(button('Файли пеш')!);
    expect(shown()).toBe('/api/media/b');
  });

  it('[005-AC8] the keyboard works, also after the button has disappeared', async () => {
    await openPost(many());
    frame().focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(shown()).toBe('/api/media/a');
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(shown()).toBe('/api/media/c');
    await userEvent.keyboard('{ArrowLeft}');
    await userEvent.click(button('Файли баъд')!);
    await userEvent.keyboard('{ArrowLeft}');
    expect(shown()).toBe('/api/media/b');
    // Inside the video the arrows belong to the player.
    fireEvent.keyDown(frame().querySelector('video')!, { key: 'ArrowRight' });
    expect(shown()).toBe('/api/media/b');
  });

  it('[005-AC8] a finger changes the file, a small or vertical move does not', async () => {
    await openPost(many());
    const swipe = (from: [number, number], to: [number, number]) => {
      const file = frame().querySelector('img, video')!;
      fireEvent.touchStart(file, { touches: [{ clientX: from[0], clientY: from[1] }] });
      fireEvent.touchEnd(file, { changedTouches: [{ clientX: to[0], clientY: to[1] }] });
    };
    swipe([200, 100], [160, 100]);
    swipe([200, 100], [140, 300]);
    expect(shown()).toBe('/api/media/a');
    swipe([200, 100], [140, 110]);
    expect(shown()).toBe('/api/media/b');

    // The bottom of a video has its controls: moving them does not change the file.
    vi.spyOn(frame().querySelector('video')!, 'getBoundingClientRect').mockReturnValue({ bottom: 400 } as DOMRect);
    swipe([200, 380], [100, 380]);
    expect(shown()).toBe('/api/media/b');
    swipe([200, 100], [300, 100]);
    expect(shown()).toBe('/api/media/a');
  });

  it('[005-AC8] one file has no buttons and no number', async () => {
    await openPost();
    expect(button('Файли баъд')).toBeNull();
    expect(main().queryByText('1 аз 1')).toBeNull();
  });
});

describe('share', () => {
  const withClipboard = (writeText?: () => Promise<void>) =>
    Object.defineProperty(navigator, 'clipboard', { value: writeText && { writeText }, configurable: true });

  it('[005-AC15] copies the full link', async () => {
    const copied = vi.fn(async () => {});
    withClipboard(copied);
    await openPost();
    fireEvent.click(button('Мубодила')!);
    fireEvent.click(button('Линкро нусха кардан')!);
    expect(await main().findByText('Линк нусха шуд')).toBeDefined();
    expect(copied).toHaveBeenCalledWith(`${window.location.origin}/p/7`);
  });

  it.each([['refused', () => Promise.reject(new Error('no'))], ['missing', undefined]])('[005-AC15] the clipboard is %s: an error', async (_name, write) => {
    withClipboard(write);
    await openPost();
    fireEvent.click(button('Мубодила')!);
    fireEvent.click(button('Линкро нусха кардан')!);
    expect((await main().findByRole('alert')).textContent).toContain('Линк нусха нашуд');
    expect(main().queryByText('Линк нусха шуд')).toBeNull();
  });
});

describe('deleting', () => {
  const sent = () => server.sent.map(({ what }) => what);
  const deleted = () => {
    delete server.answers['GET /posts/7'];
    return new Response(null, { status: 204 });
  };

  it('[005-AC16] asks first, "cancel" does nothing, "yes" opens my profile', async () => {
    server.answers['DELETE /posts/7'] = deleted;
    await openPost(mine());
    await userEvent.click(button('Нест кардан')!);
    expect(main().getByText(/баргардондан мумкин нест/)).toBeDefined();
    await userEvent.click(button('Бекор кардан')!);
    expect(main().queryByText(/баргардондан мумкин нест/)).toBeNull();
    expect(sent()).toEqual([]);

    await userEvent.click(button('Нест кардан')!);
    await userEvent.click(button('Ҳа, нест кардан')!);
    await waitFor(() => expect(address()).toBe('/u/anna'));
    expect(await screen.findByRole('heading', { name: 'anna' })).toBeDefined();
    expect(sent()).toEqual(['DELETE /posts/7']);
  });

  it('[005-AC17] another person has no delete button', async () => {
    await openPost();
    expect(button('Нест кардан')).toBeNull();
  });

  it('[005-AC26] no network: an error, the post stays, a second try works', async () => {
    server.answers['DELETE /posts/7'] = noNetwork;
    await openPost(mine());
    await userEvent.click(button('Нест кардан')!);
    await userEvent.click(button('Ҳа, нест кардан')!);
    expect((await main().findByRole('alert')).textContent).toContain('Пост нест нашуд');
    expect(address()).toBe('/p/7');
    expect(screen.getByRole('article')).toBeDefined();
    server.answers['DELETE /posts/7'] = deleted;
    await userEvent.click(button('Ҳа, нест кардан')!);
    await waitFor(() => expect(address()).toBe('/u/anna'));
  });

  it('[005-AC26] the first answer was lost: "already deleted" is a success', async () => {
    server.answers['DELETE /posts/7'] = () => refuse(404, 'NOT_FOUND');
    await openPost(mine());
    await userEvent.click(button('Нест кардан')!);
    await userEvent.click(button('Ҳа, нест кардан')!);
    await waitFor(() => expect(address()).toBe('/u/anna'));
  });
});

describe('the posts in a profile', () => {
  const list = (items: PostView[], nextCursor: string | null = null) => () => Response.json({ items, nextCursor });
  const links = () => main().getAllByRole('link', { name: /^Пост, / }).map((link) => link.getAttribute('href'));

  it('[005-AC13] three columns, marks for a video and for several files, ten at a time', async () => {
    server.answers['GET /users/anna/posts?limit=10'] = list([
      postOf({ id: '9', media: [photo('a')] }), postOf({ id: '8', media: [video('b')] }), postOf({ id: '7', media: [photo('c'), photo('d')] }),
    ], 'next-page');
    server.answers['GET /users/anna/posts?limit=10&cursor=next-page'] = list([postOf({ id: '6' })]);
    openSite('/u/anna');
    await screen.findAllByRole('link', { name: /^Пост, / });
    expect(links()).toEqual(['/p/9', '/p/8', '/p/7']);
    const tiles = within(main().getByRole('tabpanel')).getAllByRole('listitem');
    expect(tiles[0]!.parentElement!.className).toContain('grid-cols-3');
    const marks = tiles.map((tile) => within(tile).queryAllByRole('img').map((mark) => mark.getAttribute('aria-label')));
    expect(marks).toEqual([[], ['Видео дорад'], ['Якчанд файл дорад']]);

    await userEvent.click(button('Боз нишон деҳ')!);
    await waitFor(() => expect(links()).toEqual(['/p/9', '/p/8', '/p/7', '/p/6']));
    expect(button('Боз нишон деҳ')).toBeNull();
    give(postOf());
    await userEvent.click(main().getAllByRole('link', { name: /^Пост, / })[2]!);
    expect(await screen.findByRole('article')).toBeDefined();
    expect(address()).toBe('/p/7');
  });

  it('[005-AC13] no posts, no answer and "again"', async () => {
    server.answers['GET /users/anna/posts'] = noNetwork;
    openSite('/u/anna');
    expect(await screen.findByText('Постҳо бор нашуданд')).toBeDefined();
    server.answers['GET /users/anna/posts'] = list([]);
    await userEvent.click(button('Аз нав')!);
    expect(await screen.findByText('Ҳоло пост нест')).toBeDefined();
  });

  it('[005-AC14] a private account: the lock, and nothing is asked', async () => {
    const asked = vi.fn(() => refuse(403, 'PRIVATE_ACCOUNT'));
    server.answers['GET /users/bobur/posts'] = asked;
    const profile = profileOf(anna, { id: '2', username: 'bobur', isMe: false, isPrivate: true, canViewContent: false });
    server.answers['GET /users/bobur'] = () => Response.json({ profile });
    openSite('/u/bobur');
    expect(await screen.findByText('Ин аккаунт пӯшида аст')).toBeDefined();
    expect(asked).not.toHaveBeenCalled();
  });

  it('[005-AC14] the account was closed a moment ago: the lock instead of an error', async () => {
    server.answers['GET /users/bobur/posts'] = () => refuse(403, 'PRIVATE_ACCOUNT');
    server.answers['GET /users/bobur'] = () => Response.json({ profile: profileOf(anna, { id: '2', username: 'bobur', isMe: false }) });
    openSite('/u/bobur');
    expect(await screen.findByText('Ин аккаунт пӯшида аст')).toBeDefined();
  });
});

/** These letters exist only in Tajik. English must have no Cyrillic at all. */
const foreign = { ru: /[ӣӯҳҷқғ]/i, en: /[а-яёӣӯҳҷқғ]/i };

it.each([
  ['ru', 'Поделиться', 'Скопировать ссылку', 'Удалить', 'Да, удалить', 'Публикация не удалена'],
  ['en', 'Share', 'Copy the link', 'Delete', 'Yes, delete', 'The post was not deleted'],
] as const)('[005-AC28] the page and its errors in %s', async (language, share, copy, remove, yes, failed) => {
  localStorage.setItem('lahza.lang', language);
  Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
  server.answers['DELETE /posts/7'] = noNetwork;
  await openPost({ ...mine(), caption: 'text', media: [photo('a'), video('b')] });
  fireEvent.click(button(share)!);
  fireEvent.click(button(copy)!);
  await main().findByRole('alert');
  await userEvent.click(button(remove)!);
  await userEvent.click(button(yes)!);
  expect(await main().findByText(new RegExp(failed))).toBeDefined();
  const labels = [...screen.getByRole('main').querySelectorAll('[aria-label], [alt]')].map((part) => part.getAttribute('aria-label') ?? part.getAttribute('alt'));
  expect(screen.getByRole('main').textContent + labels.join(' ')).not.toMatch(foreign[language]);
});

it.each([['ru', 'Ещё раз', 'Пока нет публикаций'], ['en', 'Try again', 'No posts yet']] as const)('[005-AC28] the posts of a profile in %s', async (language, again, empty) => {
  localStorage.setItem('lahza.lang', language);
  server.answers['GET /users/anna/posts'] = noNetwork;
  openSite('/u/anna');
  await userEvent.click(await screen.findByRole('button', { name: again }));
  expect(screen.getByRole('main').textContent).not.toMatch(foreign[language]);
  server.answers['GET /users/anna/posts'] = () => Response.json({ items: [], nextCursor: null });
  await userEvent.click(await screen.findByRole('button', { name: again }));
  expect(await screen.findByText(empty)).toBeDefined();
});
