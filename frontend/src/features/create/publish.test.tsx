import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeCanvas, photo } from '../../test/fake-canvas';
import { noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { resetVideo, video, videoFile } from '../../test/fake-video';
import { address, openSite } from '../../test/open-site';
import type { PostView } from '../post/api';

vi.mock('mediabunny', async () => (await import('../../test/fake-video')).library);

const post: PostView = {
  id: '9', author: { id: '1', username: 'anna', fullName: 'Anna Karimova', avatarUrl: null },
  caption: 'Салом', hashtags: [], media: [{ id: 'file1', kind: 'IMAGE', url: '/api/media/file1', width: 100, height: 80 }],
  createdAt: '2026-12-24T10:00:00.000Z', editedAt: null, counts: { likes: 0, comments: 0, reposts: 0 },
  viewer: { liked: false, saved: false, reposted: false, canRepost: false, isOwner: true },
};
const published = () => Response.json({ post }, { status: 201 });

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  resetVideo();
  fakeCanvas();
  server = startFakeServer();
  let count = 0;
  server.answers['POST /media'] = () => {
    count += 1;
    return Response.json({ media: { id: `file${count}`, url: `/api/media/file${count}` } }, { status: 201 });
  };
  server.answers['POST /posts'] = published;
  server.answers['GET /posts/9'] = () => Response.json({ post });
  URL.createObjectURL = () => 'blob:preview';
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

const main = () => within(screen.getByRole('main'));
const named = (name: string) => photo('png', 100, name);
const tiles = () => main().queryAllByRole('listitem').map((tile) => tile.getAttribute('aria-label'));
const button = (name: string) => main().getByRole<HTMLButtonElement>('button', { name });
const text = () => main().getByLabelText<HTMLTextAreaElement>('Матн');
const write = (value: string) => fireEvent.change(text(), { target: { value } });
const choose = (...files: File[]) => fireEvent.change(main().getByLabelText('Интихоби файлҳо'), { target: { files } });
/** What was sent to POST /posts. */
const posts = () => server.sent.filter(({ what }) => what === 'POST /posts').map(({ body }) => body);
const uploads = () => server.sent.filter(({ what }) => what.startsWith('POST /media')).length;

async function open() {
  openSite('/create');
  await screen.findByRole('navigation');
}
async function openWith(...names: string[]) {
  await open();
  choose(...names.map(named));
  await waitFor(() => expect(main().getAllByText('Тайёр')).toHaveLength(names.length));
}

describe('publishing', () => {
  it('[005-AC18] makes the post and opens its page', async () => {
    await openWith('one.png', 'two.png');
    write('Салом\n#субҳ');
    await userEvent.click(button('Нашр'));
    expect(await screen.findByRole('article')).toBeDefined();
    expect(address()).toBe('/p/9');
    expect(posts()).toEqual([{ caption: 'Салом\n#субҳ', mediaIds: ['file1', 'file2'] }]);
  });

  it('[005-AC18] a second press before the answer makes no second post, and nothing can be changed', async () => {
    let answer: (response: Response) => void = () => {};
    server.answers['POST /posts'] = () => new Promise((resolve) => { answer = resolve; });
    await openWith('one.png');
    fireEvent.click(button('Нашр'));
    const waiting = await main().findByRole<HTMLButtonElement>('button', { name: 'Нашр мешавад' });
    fireEvent.click(waiting);
    expect(text().matches(':disabled')).toBe(true);
    expect(button('Гирифтан: one.png').matches(':disabled')).toBe(true);
    answer(published());
    await screen.findByRole('article');
    expect(posts()).toHaveLength(1);
  });

  it('[005-AC18] the profile shows the new post after it', async () => {
    let list: PostView[] = [];
    server.answers['GET /users/anna/posts'] = () => Response.json({ items: list, nextCursor: null });
    openSite('/u/anna');
    await screen.findByText('Ҳоло пост нест');
    await userEvent.click(screen.getByRole('button', { name: 'Сохтан' }));
    await userEvent.click(screen.getByRole('link', { name: 'Пост' }));
    choose(named('one.png'));
    await main().findByText('Тайёр');
    list = [post];
    await userEvent.click(button('Нашр'));
    await screen.findByRole('article');
    await userEvent.click(main().getByRole('link', { name: 'anna' }));
    expect(await main().findByRole('link', { name: /^Пост, / })).toBeDefined();
  });

  it('[005-AC19] without files or with a file that is not ready there is no publishing, but the text can be written after the first choice (035)', async () => {
    video.waits = true;
    await open();
    expect(main().queryByRole('button', { name: 'Нашр' })).toBeNull();
    choose(named('one.png'), videoFile('trip.mp4'));
    await main().findByText('Омода мешавад: 42%');
    expect(button('Нашр').disabled).toBe(true);
    write('Матни дигар');
    expect(text().value).toBe('Матни дигар');
    await userEvent.click(button('Гирифтан: trip.mp4'));
    expect(button('Нашр').disabled).toBe(false);
    await userEvent.click(button('Гирифтан: one.png'));
    expect(button('Нашр').disabled).toBe(true);
    expect(text().value).toBe('Матни дигар');
  });

  it('[005-AC19] a failed file stops publishing until it is sent again', async () => {
    const good = server.answers['POST /media']!;
    server.answers['POST /media'] = noNetwork;
    await open();
    choose(named('one.png'));
    await main().findByText('Сервер ҷавоб намедиҳад');
    expect(button('Нашр').disabled).toBe(true);
    server.answers['POST /media'] = good;
    await userEvent.click(button('Аз нав: one.png'));
    await waitFor(() => expect(button('Нашр').disabled).toBe(false));
  });

  it.each([
    ['no connection', noNetwork, 'Сервер ҷавоб надод'],
    ['error of the server', () => refuse(500, 'INTERNAL_ERROR'), 'Нашуд'],
  ])('[005-AC20] %s: the text and the files stay, "again" does not upload them', async (_name, answer, message) => {
    server.answers['POST /posts'] = answer;
    await openWith('one.png', 'two.png');
    write('Салом');
    await userEvent.click(button('Нашр'));
    expect((await main().findByRole('alert')).textContent).toContain(message);
    expect(address()).toBe('/create');
    expect(text().value).toBe('Салом');
    expect(text().matches(':disabled')).toBe(false);
    expect(tiles()).toEqual(['one.png', 'two.png']);

    server.answers['POST /posts'] = published;
    await userEvent.click(button('Аз нав'));
    await screen.findByRole('article');
    expect(posts()).toEqual(Array(2).fill({ caption: 'Салом', mediaIds: ['file1', 'file2'] }));
    expect(uploads()).toBe(2);
  });

  it('[005-AC20] the first answer was lost: the post may exist, and the page says so', async () => {
    server.answers['POST /posts'] = noNetwork;
    await openWith('one.png');
    await userEvent.click(button('Нашр'));
    await main().findByRole('alert');
    server.answers['POST /posts'] = () => refuse(400, 'VALIDATION_ERROR', { mediaIds: 'INVALID' });
    await userEvent.click(button('Аз нав'));
    await waitFor(() => expect(main().getByRole('alert').textContent).toContain('Шояд пост аллакай нашр шудааст'));
    expect(main().getByRole('link', { name: 'Ба профил' }).getAttribute('href')).toBe('/profile');
    expect(address()).toBe('/create');
    expect(tiles()).toEqual(['one.png']);
  });
});

it('[005-AC21] the counter counts like the server, a longer text is not published', async () => {
  await openWith('one.png');
  expect(main().getByText('0 аз 2200')).toBeDefined();
  write('  ҷон\nман \n');
  expect(main().getByText('7 аз 2200')).toBeDefined(); // spaces around do not count, a new line is one
  write(`  ${'ҷ'.repeat(2200)}  `);
  expect(main().getByText('2200 аз 2200')).toBeDefined();
  expect(button('Нашр').disabled).toBe(false);
  write('ҷ'.repeat(2201));
  expect(main().getByText('2201 аз 2200')).toBeDefined();
  expect(main().getByRole('alert').textContent).toBe('Матн хеле дароз аст');
  expect(button('Нашр').disabled).toBe(true);
});

describe('the order of the files', () => {
  it('[005-AC22] the buttons change the order on the screen and in the post', async () => {
    await openWith('one.png', 'two.png', 'three.png');
    await userEvent.click(button('Пештар: three.png'));
    expect(tiles()).toEqual(['one.png', 'three.png', 'two.png']);
    await userEvent.click(button('Баъдтар: one.png'));
    expect(tiles()).toEqual(['three.png', 'one.png', 'two.png']);
    await userEvent.click(button('Нашр'));
    await screen.findByRole('article');
    expect(posts()).toEqual([{ caption: '', mediaIds: ['file3', 'file1', 'file2'] }]);
  });

  it('[005-AC22] the first file cannot go earlier, the last one later; the keyboard stays on the button', async () => {
    await openWith('one.png', 'two.png', 'three.png');
    await userEvent.click(button('Пештар: one.png'));
    await userEvent.click(button('Баъдтар: three.png'));
    expect(tiles()).toEqual(['one.png', 'two.png', 'three.png']);
    expect(button('Пештар: one.png').getAttribute('aria-disabled')).toBe('true');
    button('Баъдтар: one.png').focus();
    await userEvent.keyboard('{Enter}{Enter}{Enter}');
    expect(tiles()).toEqual(['two.png', 'three.png', 'one.png']);
    expect(document.activeElement).toBe(button('Баъдтар: one.png'));
  });

  it('[005-AC22] the order survives adding, removing, refusing and sending again', async () => {
    let openVideo = () => {};
    video.seconds = 31; // too long, but we learn it later
    video.opens = new Promise((done) => { openVideo = done; });
    const good = server.answers['POST /media']!;
    await open();
    choose(named('one.png'), named('two.png'), videoFile('long.mp4'), named('three.png'));
    await waitFor(() => expect(tiles()).toHaveLength(4));
    await waitFor(() => expect(main().getAllByText('Тайёр')).toHaveLength(2));
    await userEvent.click(button('Пештар: three.png'));
    await userEvent.click(button('Пештар: three.png'));
    await userEvent.click(button('Пештар: three.png'));
    expect(tiles()).toEqual(['three.png', 'one.png', 'two.png', 'long.mp4']);

    server.answers['POST /media'] = noNetwork;
    choose(named('four.png'));
    await waitFor(() => expect(tiles()).toEqual(['three.png', 'one.png', 'two.png', 'long.mp4', 'four.png']));
    openVideo(); // the video is refused, three.png and four.png fail
    await main().findByText(/^long.mp4: /);
    await waitFor(() => expect(main().getAllByText('Сервер ҷавоб намедиҳад')).toHaveLength(2));
    expect(tiles()).toEqual(['three.png', 'one.png', 'two.png', 'four.png']);
    await userEvent.click(button('Гирифтан: one.png'));
    server.answers['POST /media'] = good;
    await userEvent.click(button('Аз нав: four.png'));
    await userEvent.click(button('Аз нав: three.png'));
    await waitFor(() => expect(main().getAllByText('Тайёр')).toHaveLength(3));
    expect(tiles()).toEqual(['three.png', 'two.png', 'four.png']);
    await userEvent.click(button('Нашр'));
    await screen.findByRole('article');
    expect(posts()).toEqual([{ caption: '', mediaIds: ['file4', 'file2', 'file3'] }]);
  });
});

it.each([
  ['ru', 'Выбрать файлы', 'Опубликовать', 'Текст', /[ӣӯҳҷқғ]/i],
  ['en', 'Choose files', 'Publish', 'Text', /[а-яёӣӯҳҷқғ]/i],
] as const)('[005-AC28] the new post and its errors in %s', async (language, chooseName, publish, textName, foreign) => {
  localStorage.setItem('lahza.lang', language);
  await open();
  fireEvent.change(main().getByLabelText(chooseName), { target: { files: [named('one.png'), named('two.png')] } });
  await waitFor(() => expect(button(publish).disabled).toBe(false));
  const check = () => {
    const labels = [...screen.getByRole('main').querySelectorAll('[aria-label]')].map((part) => part.getAttribute('aria-label'));
    expect(screen.getByRole('main').textContent + labels.join(' ')).not.toMatch(foreign);
  };
  const answers = [noNetwork, () => refuse(500, 'INTERNAL_ERROR'), () => refuse(400, 'VALIDATION_ERROR', { mediaIds: 'INVALID' })];
  let last = '';
  for (const answer of answers) {
    server.answers['POST /posts'] = answer;
    await userEvent.click(within(main().getByRole('heading', { level: 1 }).parentElement!).getAllByRole('button').at(-1)!); // its name changes
    await waitFor(() => expect(main().getByRole('alert').textContent).not.toBe(last));
    last = main().getByRole('alert').textContent!;
    check();
  }
  fireEvent.change(main().getByLabelText(textName), { target: { value: 'a'.repeat(2201) } });
  check();
});
