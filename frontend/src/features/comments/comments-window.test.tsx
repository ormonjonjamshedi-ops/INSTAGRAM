import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeDialog } from '../../test/fake-dialog';
import { startFakeServer } from '../../test/fake-server';
import { address, openSite } from '../../test/open-site';
import type { PostView } from '../post/api';
import type { CommentView } from './api';

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer();
  fakeDialog();
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

const person = (username: string) => ({ id: username, username, fullName: username, avatarUrl: null });
const postOf = (comments: number, kind: 'IMAGE' | 'VIDEO' = 'IMAGE'): PostView => ({
  id: '7', author: person('bobur'), caption: 'the post', hashtags: [],
  media: [{ id: 'a', kind, url: '/api/media/a', width: 100, height: 80 }],
  createdAt: '2026-12-24T10:00:00.000Z', editedAt: null, counts: { likes: 0, comments, reposts: 0 },
  viewer: { liked: false, saved: false, reposted: false, canRepost: true, isOwner: false },
});
const commentOf = (id: string, canDelete = false): CommentView => ({
  id, parentId: null, author: person('karim'), text: `text ${id}`, photo: null, createdAt: '2026-12-24T10:00:00.000Z',
  counts: { likes: 0, replies: 0 }, viewer: { liked: false, canDelete },
});
const feedOf = (post: PostView) => () => Response.json({ items: [{ key: '7', section: 'following', repostedBy: null, post }], nextCursor: null });
const comments = (items: CommentView[], canReact = true) => () => Response.json({ items, nextCursor: null, canReact });

/** Opens the feed with one post and presses its comment button. */
async function openWindow(items: CommentView[], { canReact = true, post = postOf(items.length) } = {}) {
  server.answers['GET /feed'] = feedOf(post);
  server.answers['GET /posts/7/comments'] = comments(items, canReact);
  openSite('/');
  await userEvent.click(await commentButton(items.length));
  return within(await screen.findByRole('dialog', { name: `Комментҳо (${items.length})` }));
}
const commentButton = (number: number) => screen.findByRole('button', { name: `Комментҳо (${number})` });
const expectClosed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

it('[008-AC12] the comment button of the feed opens the comments over the feed, the address stays', async () => {
  const dialog = await openWindow([commentOf('1'), commentOf('2')]);
  expect(await dialog.findByText('text 1')).toBeDefined();
  expect(dialog.getByRole('heading', { name: 'Комментҳо (2)' })).toBeDefined();
  expect(dialog.getByRole('textbox', { name: 'Комменти шумо' })).toBeDefined();
  expect(address()).toBe('/');
  expect(screen.getByText('the post')).toBeDefined(); // the feed is still there
});

it('[008-AC12] nobody asks for the comments before the press', async () => {
  const asked = vi.fn(comments([]));
  server.answers['GET /feed'] = feedOf(postOf(0));
  server.answers['GET /posts/7/comments'] = asked;
  openSite('/');
  await commentButton(0);
  expect(asked).not.toHaveBeenCalled();
});

it('[008-AC12] the button, Escape and a press outside close it, a press inside does not', async () => {
  const dialog = await openWindow([commentOf('1')]);
  await userEvent.click(await dialog.findByText('text 1'));
  await userEvent.click(dialog.getByRole('button', { name: 'Пӯшидан' }));
  await expectClosed();

  await userEvent.click(await commentButton(1));
  fireEvent(await screen.findByRole('dialog'), new Event('cancel', { cancelable: true })); // Escape
  await expectClosed();

  await userEvent.click(await commentButton(1));
  await userEvent.click(await screen.findByRole('dialog')); // the dark place around the window belongs to <dialog>
  await expectClosed();
});

it('[008-AC12] text that I select with the mouse and leave the window does not close it', async () => {
  const dialog = await openWindow([commentOf('1')]);
  fireEvent.mouseDown(await dialog.findByText('text 1'));
  fireEvent.click(screen.getByRole('dialog')); // the button of the mouse was released outside
  expect(screen.queryByRole('dialog')).not.toBeNull();
});

it('[009-AC20] a comment written in the window is the first one, the number grows in the window and in the feed', async () => {
  const dialog = await openWindow([commentOf('1')]);
  await dialog.findByText('text 1');
  server.answers['POST /posts/7/comments'] = () => {
    server.answers['GET /feed'] = feedOf(postOf(2));
    return Response.json({ comment: commentOf('mine') }, { status: 201 });
  };
  await userEvent.type(dialog.getByRole('textbox'), 'hello');
  await userEvent.click(dialog.getByRole('button', { name: 'Нашр' }));
  await dialog.findByText('text mine');
  expect(dialog.getAllByText(/^text /).map((text) => text.textContent)).toEqual(['text mine', 'text 1']);
  expect(await dialog.findByRole('heading', { name: 'Комментҳо (2)' })).toBeDefined();
  await userEvent.click(dialog.getByRole('button', { name: 'Пӯшидан' }));
  expect(await commentButton(2)).toBeDefined();
});

it('[009-AC11] Escape closes only the small menu of a comment, not the window', async () => {
  const dialog = await openWindow([commentOf('1', true)]);
  await userEvent.click(await dialog.findByRole('button', { name: 'Амалҳо' }));
  // When a page takes Escape for itself, the browser does not close <dialog>.
  const isLeftToBrowser = fireEvent.keyDown(dialog.getByRole('button', { name: 'Амалҳо' }), { key: 'Escape' });
  expect(isLeftToBrowser).toBe(false);
  expect(dialog.queryByRole('button', { name: 'Нест кардан' })).toBeNull();
  // The menu is closed: now Escape belongs to the window.
  expect(fireEvent.keyDown(dialog.getByRole('button', { name: 'Амалҳо' }), { key: 'Escape' })).toBe(true);
});

it('[009-AC15] a person who may only read has no form', async () => {
  const dialog = await openWindow([commentOf('1')], { canReact: false });
  await dialog.findByText('text 1');
  expect(dialog.queryByRole('textbox')).toBeNull();
});

it('[008-AC12] a video of the feed stops', async () => {
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  await openWindow([], { post: postOf(0, 'VIDEO') });
  expect(pause).toHaveBeenCalled();
});

it.each([['ru', 'Комментарии (1)', 'Закрыть'], ['en', 'Comments (1)', 'Close']] as const)('[009-AC22] the window in %s', async (language, title, close) => {
  localStorage.setItem('lahza.lang', language);
  server.answers['GET /feed'] = feedOf(postOf(1));
  server.answers['GET /posts/7/comments'] = comments([commentOf('1')]);
  openSite('/');
  await userEvent.click(await screen.findByRole('button', { name: title }));
  const dialog = within(await screen.findByRole('dialog', { name: title }));
  await userEvent.click(dialog.getByRole('button', { name: close }));
  await expectClosed();
});
