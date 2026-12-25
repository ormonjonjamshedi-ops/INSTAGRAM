// A photo in a comment: choosing, sending and showing it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeCanvas, photo } from '../../test/fake-canvas';
import { fakeDialog } from '../../test/fake-dialog';
import { noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { openSite } from '../../test/open-site';
import type { PostView } from '../post/api';
import type { CommentView } from './api';

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer();
  fakeDialog();
  fakeCanvas();
  HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  HTMLMediaElement.prototype.pause = vi.fn();
  URL.createObjectURL = () => 'blob:preview';
  URL.revokeObjectURL = vi.fn();
  let count = 0;
  server.answers['POST /media'] = () => Response.json({ media: { id: `file${(count += 1)}`, url: `/api/media/file${count}` } }, { status: 201 });
  server.answers['POST /posts/7/comments'] = () => {
    const { text, mediaId } = server.sent.at(-1)!.body as { text: string; mediaId?: string };
    return Response.json({ comment: commentOf('mine', text, mediaId) }, { status: 201 });
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

const person = (username: string) => ({ id: `id-${username}`, username, fullName: username, avatarUrl: null });
const post: PostView = {
  id: '7', author: person('bobur'), caption: '', hashtags: [],
  media: [{ id: 'v', kind: 'VIDEO', url: '/api/media/v', width: 720, height: 1280 }],
  createdAt: '2026-12-25T10:00:00.000Z', editedAt: null, counts: { likes: 0, comments: 1, reposts: 0 },
  viewer: { liked: false, saved: false, reposted: false, canRepost: true, isOwner: false },
};
const commentOf = (id: string, text: string, mediaId?: string): CommentView => ({
  id, parentId: null, author: person('karim'), text, createdAt: '2026-12-25T10:00:00.000Z',
  photo: mediaId === undefined ? null : { url: `/api/media/${mediaId}`, width: 100, height: 80 },
  counts: { likes: 0, replies: 0 }, viewer: { liked: false, canDelete: false },
});

/** The same photo works in both forms: under a reel and on the page of a post. */
async function openForm(place: string) {
  server.answers['GET /reels'] = () => Response.json({ items: [{ followState: 'none', likedBy: [], post }], nextCursor: null });
  server.answers['GET /posts/7'] = () => Response.json({ post });
  server.answers['GET /posts/7/comments'] = () => Response.json({ items: [commentOf('1', 'first', 'old')], nextCursor: null, canReact: true });
  openSite(place === 'reel' ? '/reels' : '/p/7');
  if (place === 'reel') await userEvent.click(await screen.findByRole('button', { name: 'Комментҳо (1)' }));
  await screen.findByRole('textbox', { name: 'Комменти шумо' });
}
const input = () => screen.getByLabelText<HTMLInputElement>('Илова кардани сурат');
const choose = (file: File) => fireEvent.change(input(), { target: { files: [file] } });
const sendButton = () => screen.queryByRole<HTMLButtonElement>('button', { name: 'Нашр' });
const field = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Комменти шумо' });
const bodies = () => server.sent.filter(({ what }) => what === 'POST /posts/7/comments').map(({ body }) => body);
const uploads = () => server.sent.filter(({ what }) => what.startsWith('POST /media')).map(({ what }) => what);

describe.each(['reel', 'post'])('the form of a %s', (place) => {
  it('[009-AC25] the photo is shown, made small and sent, also without a text', async () => {
    await openForm(place);
    choose(photo());
    expect(await screen.findByText('Тайёр')).toBeDefined();
    expect(uploads()).toEqual(['POST /media?width=1440&height=720']);
    await userEvent.click(sendButton()!);
    await waitFor(() => expect(bodies()).toEqual([{ text: '', mediaId: 'file1' }]));
    await waitFor(() => expect(screen.getAllByRole('img', { name: 'Сурати karim' })).toHaveLength(2));
    expect(screen.queryByText('Тайёр')).toBeNull(); // the form is empty again
  });

  it('[009-AC25] a second photo takes the place of the first one, a removed photo is not sent', async () => {
    await openForm(place);
    choose(photo('png', 100, 'one.png'));
    await screen.findByText('Тайёр');
    choose(photo('png', 100, 'two.png'));
    await screen.findByRole('listitem', { name: 'two.png' });
    expect(screen.queryByRole('listitem', { name: 'one.png' })).toBeNull();
    await screen.findByText('Тайёр');
    await userEvent.type(field(), 'hi');
    await userEvent.click(screen.getByRole('button', { name: 'Гирифтан: two.png' }));
    await userEvent.click(sendButton()!);
    await waitFor(() => expect(bodies()).toEqual([{ text: 'hi' }]));
  });

  it('[009-AC25] nothing is sent until the photo is on the server, a failed one has "again"', async () => {
    await openForm(place);
    const upload = server.answers['POST /media']!;
    server.answers['POST /media'] = noNetwork;
    await userEvent.type(field(), 'hi');
    choose(photo());
    const again = await screen.findByRole('button', { name: 'Аз нав: me.png' });
    expect(sendButton()!.disabled).toBe(true);
    server.answers['POST /media'] = upload;
    await userEvent.click(again);
    await screen.findByText('Тайёр');
    await userEvent.click(sendButton()!);
    await waitFor(() => expect(bodies()).toEqual([{ text: 'hi', mediaId: 'file1' }]));
  });

  it('[009-AC25] a video is refused with its reason', async () => {
    await openForm(place);
    choose(new File(['\0\0\0\x18ftypisom'], 'clip.mp4', { type: 'video/mp4' }));
    expect((await screen.findByRole('alert')).textContent).toBe('clip.mp4: Танҳо JPG, PNG ё WebP');
    expect(uploads()).toEqual([]);
  });

  it('[009-AC21] an error keeps the text and the photo', async () => {
    await openForm(place);
    await userEvent.type(field(), 'hi');
    choose(photo());
    await screen.findByText('Тайёр');
    server.answers['POST /posts/7/comments'] = () => refuse(500, 'INTERNAL_ERROR');
    await userEvent.click(sendButton()!);
    expect((await screen.findByRole('alert')).textContent).toBe('Нашуд. Матн мемонад, аз нав кӯшиш кунед.');
    expect(field().value).toBe('hi');
    expect(screen.getByText('Тайёр')).toBeDefined();
  });

  it('[009-AC25] the photo of a comment stands below its text and opens big', async () => {
    await openForm(place);
    const row = within((await screen.findByText('first')).closest('article')!);
    const picture = row.getByRole<HTMLImageElement>('img', { name: 'Сурати karim' });
    expect([picture.getAttribute('src'), picture.width, picture.height]).toEqual(['/api/media/old', 100, 80]);
    expect(picture.closest('a')!.getAttribute('href')).toBe('/api/media/old');
    expect(row.getByText('first').compareDocumentPosition(picture) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

it.each([['ru', 'Добавить фото', 'Фото от karim'], ['en', 'Add a photo', 'Photo by karim']])('[009-AC22] the photo in %s', async (language, button, name) => {
  localStorage.setItem('lahza.lang', language);
  server.answers['GET /posts/7'] = () => Response.json({ post });
  server.answers['GET /posts/7/comments'] = () => Response.json({ items: [commentOf('1', '', 'old')], nextCursor: null, canReact: true });
  openSite('/p/7');
  expect(await screen.findByLabelText(button)).toBeDefined();
  expect(screen.getByRole('img', { name })).toBeDefined();
});
