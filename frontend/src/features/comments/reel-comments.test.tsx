import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeDialog } from '../../test/fake-dialog';
import { refuse, startFakeServer } from '../../test/fake-server';
import { openSite } from '../../test/open-site';
import type { ReelView } from '../reels/api';
import type { CommentView } from './api';

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer();
  fakeDialog();
  HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  HTMLMediaElement.prototype.pause = vi.fn();
  HTMLElement.prototype.setPointerCapture = vi.fn(); // the test browser has no real finger
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

const person = (username: string) => ({ id: `id-${username}`, username, fullName: username, avatarUrl: null });
const reel = (number: number): ReelView => ({
  followState: 'none', likedBy: [],
  post: {
    id: '7', author: person('bobur'), caption: '', hashtags: [],
    media: [{ id: 'v', kind: 'VIDEO', url: '/api/media/v', width: 720, height: 1280 }],
    createdAt: '2026-12-25T10:00:00.000Z', editedAt: null, counts: { likes: 0, comments: number, reposts: 0 },
    viewer: { liked: false, saved: false, reposted: false, canRepost: true, isOwner: false },
  },
});
type Changes = Partial<Pick<CommentView, 'parentId'>> & { by?: string; likes?: number; replies?: number };
const commentOf = (id: string, { by = 'karim', likes = 0, replies = 0, parentId = null }: Changes = {}): CommentView => ({
  id, parentId, author: person(by), text: `text ${id}`, photo: null, createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  counts: { likes, replies }, viewer: { liked: false, canDelete: false },
});
const part = (items: CommentView[], canReact = true) => () => Response.json({ items, nextCursor: null, canReact });
const sent = () => server.sent.filter(({ what }) => what.endsWith('/comments'));

/** Opens the comments of a reel. */
async function openSheet(items: CommentView[], canReact = true) {
  server.answers['GET /reels'] = () => Response.json({ items: [reel(items.length)], nextCursor: null });
  server.answers['GET /posts/7'] = () => Response.json({ post: reel(items.length).post });
  server.answers['GET /posts/7/comments'] = part(items, canReact);
  openSite('/reels');
  await userEvent.click(await screen.findByRole('button', { name: `Комментҳо (${items.length})` }));
  return within(await screen.findByRole('dialog', { name: `Комментҳо (${items.length})` }));
}
type Sheet = Awaited<ReturnType<typeof openSheet>>;
const row = async (sheet: Sheet, id: string) => within((await sheet.findByText(`text ${id}`)).closest('article')!);
const field = (sheet: Sheet, name = 'Комменти шумо') => sheet.getByRole<HTMLTextAreaElement>('textbox', { name });
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

describe('the sheet over a reel', () => {
  it('[015-AC15] the video becomes small, goes on above the sheet, and is big again after it', async () => {
    await openSheet([]);
    const frame = screen.getByRole('article', { name: /bobur/ }).querySelector('[data-small]');
    expect(frame).not.toBeNull();
    expect(frame!.querySelector('video')).not.toBeNull();
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true })); // Escape
    await closed();
    expect(document.querySelector('[data-small]')).toBeNull();
  });

  it('[015-AC15] the handle closes it: a press, or a long movement down', async () => {
    const sheet = await openSheet([]);
    const handle = sheet.getByRole('button', { name: 'Пӯшидан' });
    const move = (to: number) => {
      fireEvent.pointerDown(handle, { clientY: 100 });
      fireEvent.pointerMove(handle, { clientY: to });
      fireEvent.pointerUp(handle, { clientY: to });
    };
    move(130); // too short
    expect(screen.queryByRole('dialog')).not.toBeNull();
    move(250);
    await closed();
    await userEvent.click(await screen.findByRole('button', { name: 'Комментҳо (0)' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Пӯшидан' }));
    await closed();
  });
});

describe('a comment under a reel', () => {
  it('[009-AC5] name, time and "author" in one line, the text below, the number under the heart', async () => {
    const sheet = await openSheet([commentOf('1', { by: 'bobur', likes: 4 }), commentOf('2')]);
    const first = await row(sheet, '1');
    const line = first.getByRole('link', { name: 'bobur' }).parentElement!;
    expect(line.textContent).toBe('bobur2 соат• Муаллиф');
    expect(line.contains(first.getByText('text 1'))).toBe(false);
    expect(first.getByRole('button', { name: 'Like мондан (4)' }).textContent).toBe('4');
    expect(first.queryByText('4 like')).toBeNull();
    const second = await row(sheet, '2');
    expect(second.queryByText(/Муаллиф/)).toBeNull();
    expect(second.getByRole('button', { name: 'Like мондан (0)' }).textContent).toBe('');
  });

  it('[012-AC8] a person with a story has a ring, new or seen', async () => {
    const story = { id: 's', media: reel(0).post.media[0], createdAt: '2026-12-25T10:00:00.000Z', isSeen: false, viewCount: null };
    server.answers['GET /stories'] = () => Response.json({ items: [
      { author: person('karim'), isMe: false, hasUnseen: true, stories: [story] },
      { author: person('sabo'), isMe: false, hasUnseen: false, stories: [story] },
    ] });
    const sheet = await openSheet([commentOf('1'), commentOf('2', { by: 'sabo' }), commentOf('3', { by: 'dilnoza' })]);
    const look = async (id: string) => (await sheet.findByText(`text ${id}`)).closest('article')!.querySelector('[data-ring]')?.getAttribute('data-ring');
    await waitFor(async () => expect(await look('1')).toBe('new'));
    expect(await look('2')).toBe('seen');
    expect(await look('3')).toBeUndefined();
  });

  it('[009-AC5] stories that did not come do not touch the comments', async () => {
    server.answers['GET /stories'] = () => refuse(500, 'INTERNAL_ERROR');
    const sheet = await openSheet([commentOf('1')]);
    expect(await sheet.findByText('text 1')).toBeDefined();
    expect(sheet.queryByRole('alert')).toBeNull();
  });

  it('[009-AC15] a person who may only read sees the likes in words and no form', async () => {
    const sheet = await openSheet([commentOf('1', { likes: 3 })], false);
    expect((await row(sheet, '1')).getByText('3 like')).toBeDefined();
    expect(sheet.queryByRole('textbox')).toBeNull();
    expect(sheet.queryByRole('button', { name: '🔥' })).toBeNull();
  });
});

describe('writing under a reel', () => {
  it('[009-AC19] an emoji is added to the text, the send button appears only with a text', async () => {
    const sheet = await openSheet([]);
    await sheet.findByRole('textbox');
    expect(sheet.queryByRole('button', { name: 'Нашр' })).toBeNull();
    await userEvent.type(field(sheet), 'wow');
    await userEvent.click(sheet.getByRole('button', { name: '🔥' }));
    expect(field(sheet).value).toBe('wow🔥');
    server.answers['POST /posts/7/comments'] = () => Response.json({ comment: commentOf('mine') }, { status: 201 });
    await userEvent.click(sheet.getByRole('button', { name: 'Нашр' }));
    await sheet.findByText('text mine');
    expect(sent()).toEqual([{ what: 'POST /posts/7/comments', body: { text: 'wow🔥' } }]);
    expect(field(sheet).value).toBe('');
  });

  it('[009-AC19] an emoji stands where the person writes, not always at the end', async () => {
    const sheet = await openSheet([]);
    await userEvent.type(await sheet.findByRole('textbox'), 'ab');
    field(sheet).setSelectionRange(1, 1);
    await userEvent.click(sheet.getByRole('button', { name: '🔥' }));
    expect(field(sheet).value).toBe('a🔥b');
  });

  it('[009-AC19] the counter and the limit of 500 letters are the same', async () => {
    const sheet = await openSheet([]);
    await userEvent.click(await sheet.findByRole('textbox'));
    await userEvent.paste('a'.repeat(500));
    expect(sheet.getByText('500 аз 500')).toBeDefined();
    await userEvent.click(sheet.getByRole('button', { name: '🔥' }));
    expect(sheet.getByRole('alert').textContent).toBe('Матн хеле дароз аст');
    expect(sheet.getByRole<HTMLButtonElement>('button', { name: 'Нашр' }).disabled).toBe(true);
  });

  it('[009-AC3] a reply is written in the same field, the text stays, and it can be cancelled', async () => {
    server.answers['GET /comments/1/replies'] = part([commentOf('a', { parentId: '1', by: 'sabo' })]);
    const sheet = await openSheet([commentOf('1', { replies: 1 })]);
    await userEvent.type(await sheet.findByRole('textbox'), 'hello');
    await userEvent.click((await row(sheet, '1')).getByRole('button', { name: 'Ҷавоб додан' }));
    expect(sheet.getAllByRole('textbox')).toHaveLength(1);
    expect(document.activeElement).toBe(field(sheet, 'Ҷавоб ба karim'));
    expect(field(sheet, 'Ҷавоб ба karim').value).toBe('hello');
    await userEvent.click(sheet.getByRole('button', { name: 'Бекор кардан' }));
    expect(field(sheet).value).toBe('hello');
    // A reply to a reply goes to the main comment.
    await userEvent.click((await row(sheet, 'a')).getByRole('button', { name: 'Ҷавоб додан' }));
    server.answers['POST /posts/7/comments'] = () => Response.json({ comment: commentOf('mine', { parentId: '1' }) }, { status: 201 });
    await userEvent.click(sheet.getByRole('button', { name: 'Нашр' }));
    await sheet.findByText('text mine');
    expect(sent()).toEqual([{ what: 'POST /posts/7/comments', body: { text: 'hello', parentId: '1' } }]);
    expect(field(sheet).value).toBe(''); // the next text is a comment again
  });

  it('[009-AC21] an error keeps the text', async () => {
    const sheet = await openSheet([]);
    await userEvent.type(await sheet.findByRole('textbox'), 'hello');
    server.answers['POST /posts/7/comments'] = () => refuse(500, 'INTERNAL_ERROR');
    await userEvent.click(sheet.getByRole('button', { name: 'Нашр' }));
    expect((await sheet.findByRole('alert')).textContent).toBe('Нашуд. Матн мемонад, аз нав кӯшиш кунед.');
    expect(field(sheet).value).toBe('hello');
  });
});

it.each([
  ['ru', 'Комментарии (1)', '2 ч• Автор', 'Что вы об этом думаете?'],
  ['en', 'Comments (1)', '2 h• Author', 'What do you think about this?'],
] as const)('[009-AC22] the sheet in %s', async (language, title, line, placeholder) => {
  localStorage.setItem('lahza.lang', language);
  server.answers['GET /reels'] = () => Response.json({ items: [reel(1)], nextCursor: null });
  server.answers['GET /posts/7'] = () => Response.json({ post: reel(1).post });
  server.answers['GET /posts/7/comments'] = part([commentOf('1', { by: 'bobur' })]);
  openSite('/reels');
  await userEvent.click(await screen.findByRole('button', { name: title }));
  const sheet = within(await screen.findByRole('dialog', { name: title }));
  expect((await sheet.findByRole('link', { name: 'bobur' })).parentElement!.textContent).toBe(`bobur${line}`);
  expect(sheet.getByRole<HTMLTextAreaElement>('textbox').placeholder).toBe(placeholder);
});
