import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { openSite } from '../../test/open-site';
import { postDate, type PostView } from '../post/api';
import type { CommentView } from './api';

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

const LIST = 'GET /posts/7/comments';
const noContent = () => new Response(null, { status: 204 });
const sent = () => server.sent.map((request) => request.what);

const postOf = (comments: number): PostView => ({
  id: '7', author: { id: '2', username: 'bobur', fullName: 'Bobur Aliev', avatarUrl: null },
  caption: 'the post', hashtags: [], media: [{ id: 'a', kind: 'IMAGE', url: '/api/media/a', width: 100, height: 80 }],
  createdAt: '2026-12-24T10:00:00.000Z', editedAt: null, counts: { likes: 0, comments, reposts: 0 },
  viewer: { liked: false, saved: false, reposted: false, canRepost: true, isOwner: false },
});
type Changes = Partial<Pick<CommentView, 'parentId' | 'text' | 'createdAt'>> & { likes?: number; replies?: number; liked?: boolean; canDelete?: boolean };

/** A comment of Karim. Its text is "text <id>". */
const commentOf = (id: string, { likes = 0, replies = 0, liked = false, canDelete = false, ...changes }: Changes = {}): CommentView => ({
  id, parentId: null, author: { id: '3', username: 'karim', fullName: 'Karim Rahimov', avatarUrl: '/api/media/face' },
  text: `text ${id}`, photo: null, createdAt: '2026-12-24T10:00:00.000Z', counts: { likes, replies }, viewer: { liked, canDelete }, ...changes,
});
const part = (items: CommentView[], nextCursor: string | null = null, canReact = true) => () => Response.json({ items, nextCursor, canReact });

async function openPost(comments: CommentView[], { count = comments.length, canReact = true } = {}) {
  server.answers['GET /posts/7'] = () => Response.json({ post: postOf(count) });
  server.answers[LIST] = part(comments, null, canReact);
  openSite('/p/7');
  if (comments[0]) await screen.findByText(comments[0].text);
  else await screen.findByText('Ҳоло коммент нест');
}
const section = () => within(screen.getByRole('region', { name: /^Комментҳо/ }));
const texts = () => section().queryAllByText(/^text /).map((text) => text.textContent);
const button = (name: string | RegExp) => section().queryByRole('button', { name });
const press = async (name: string | RegExp) => userEvent.click(await section().findByRole('button', { name }));
/** The row of one comment, without its replies. */
const row = (id: string) => within(section().getByText(`text ${id}`).closest('article')!);
/** "Delete" stands inside the "…" button of a comment. */
async function pressDelete(id: string) {
  await userEvent.click(row(id).getByRole('button', { name: 'Амалҳо' }));
  await userEvent.click(row(id).getByRole('button', { name: 'Нест кардан' }));
}
const field = (name = 'Комменти шумо') => section().getByLabelText<HTMLTextAreaElement>(name);

describe('the list of comments', () => {
  it('[009-AC5] shows the writer and the text in one line, the short time and the likes, in the order of the server', async () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    await openPost([commentOf('1', { likes: 4, createdAt: twoHoursAgo }), commentOf('2')]);
    expect(texts()).toEqual(['text 1', 'text 2']);
    const name = row('1').getByRole('link', { name: 'karim' });
    expect(name.getAttribute('href')).toBe('/u/karim');
    expect(row('1').getByText('text 1').parentElement).toBe(name.parentElement);
    expect(row('1').getByText('text 1').className).toContain('whitespace-pre-line');
    const time = row('1').getByText('2 соат');
    expect(time.getAttribute('datetime')).toBe(twoHoursAgo);
    expect(time.title).toBe(postDate(twoHoursAgo)); // the full date
    expect(row('1').getByText('4 like')).toBeDefined();
    expect(row('1').getByRole('button', { name: 'Like мондан (4)' })).toBeDefined();
  });

  it('[009-AC5] a comment without likes has a heart and no "0"', async () => {
    await openPost([commentOf('1')]);
    expect(row('1').getByRole('button', { name: 'Like мондан (0)' }).textContent).toBe('');
    expect(row('1').queryByText(/0/)).toBeNull();
  });

  it('[009-AC5] [009-AC7] ten at a time, and a comment that moved is shown once', async () => {
    const ids = Array.from({ length: 10 }, (_, i) => String(i + 1));
    server.answers['GET /posts/7/comments?limit=10&cursor=next'] = part([commentOf('10'), commentOf('11')]);
    await openPost([]);
    cleanup();
    server.answers['GET /posts/7/comments?limit=10'] = part(ids.map((id) => commentOf(id)), 'next');
    openSite('/p/7');
    await screen.findByText('text 10');
    await press('Боз нишон деҳ');
    await screen.findByText('text 11');
    expect(texts()).toEqual([...ids, '11'].map((id) => `text ${id}`));
    expect(button('Боз нишон деҳ')).toBeNull();
  });

  it('[009-AC9] loading, an error with a retry, empty; the post stays', async () => {
    let answer: (response: Response) => void = () => {};
    server.answers['GET /posts/7'] = () => Response.json({ post: postOf(0) });
    server.answers[LIST] = () => new Promise((resolve) => { answer = resolve; });
    openSite('/p/7');
    expect(await screen.findByText('Комментҳо бор мешаванд')).toBeDefined();
    answer(refuse(500, 'INTERNAL_ERROR'));
    expect(await screen.findByText('Комментҳо бор нашуданд')).toBeDefined();
    expect(screen.getByText('the post')).toBeDefined();
    server.answers[LIST] = part([]);
    await press('Аз нав');
    expect(await screen.findByText('Ҳоло коммент нест')).toBeDefined();
  });

  it('[009-AC9] the next part has an error: the first one stays, a second try works', async () => {
    server.answers['GET /posts/7'] = () => Response.json({ post: postOf(2) });
    server.answers['GET /posts/7/comments?limit=10'] = part([commentOf('1')], 'next');
    server.answers['GET /posts/7/comments?limit=10&cursor=next'] = noNetwork;
    openSite('/p/7');
    await screen.findByText('text 1');
    await press('Боз нишон деҳ');
    expect((await section().findByRole('alert')).textContent).toBe('Комментҳо бор нашуданд');
    expect(texts()).toEqual(['text 1']);
    server.answers['GET /posts/7/comments?limit=10&cursor=next'] = part([commentOf('2')]);
    await press('Боз нишон деҳ');
    await screen.findByText('text 2');
    expect(section().queryByRole('alert')).toBeNull();
  });

  it('[009-AC15] a person who sees the post only because of the save reads and cannot write', async () => {
    await openPost([commentOf('1', { likes: 2 })], { canReact: false });
    expect(section().queryByRole('textbox')).toBeNull();
    expect(button('Ҷавоб додан')).toBeNull();
    expect(button(/^Like/)).toBeNull();
    expect(section().getByText('2 like')).toBeDefined();
  });

  it('[009-AC16] my own like can be taken back even then', async () => {
    server.answers['DELETE /comments/1/like'] = noContent;
    await openPost([commentOf('1', { likes: 2, liked: true })], { canReact: false });
    await press('Like-ро гирифтан (2)');
    expect(await section().findByText('1 like')).toBeDefined();
  });
});

describe('replies', () => {
  const REPLIES = 'GET /comments/1/replies';
  const replyOf = (id: string, minute = 0) => commentOf(id, { parentId: '1', createdAt: `2026-12-24T11:${10 + minute}:00.000Z` });

  it('[009-AC6] they are hidden until the button, ten at a time, and can be hidden again', async () => {
    const asked = vi.fn(part([replyOf('a', 1)], 'next'));
    server.answers[`${REPLIES}?limit=10`] = asked;
    server.answers[`${REPLIES}?limit=10&cursor=next`] = part([replyOf('b', 2)]);
    await openPost([commentOf('1', { replies: 2 }), commentOf('2')]);
    expect(asked).not.toHaveBeenCalled();
    expect(section().getAllByRole('button', { name: /^Дидани ҷавобҳо/ })).toHaveLength(1); // the second comment has no replies
    await press('Дидани ҷавобҳо (2)');
    await screen.findByText('text a');
    await press('Боз нишон деҳ');
    await screen.findByText('text b');
    expect(texts()).toEqual(['text 1', 'text a', 'text b', 'text 2']);
    await press('Пинҳон кардан');
    expect(texts()).toEqual(['text 1', 'text 2']);
  });

  it('[009-AC9] an error of the replies does not hide the comments', async () => {
    server.answers[REPLIES] = noNetwork;
    await openPost([commentOf('1', { replies: 1 })]);
    await press('Дидани ҷавобҳо (1)');
    await section().findByRole('alert');
    server.answers[REPLIES] = part([replyOf('a')]);
    await press('Аз нав');
    await screen.findByText('text a');
    expect(texts()).toEqual(['text 1', 'text a']);
  });

  it('[009-AC3] [009-AC20] a reply to a reply goes to the same comment and is the last one', async () => {
    server.answers[`${REPLIES}?limit=10`] = part([replyOf('a', 1)], 'next');
    server.answers['POST /posts/7/comments'] = () => Response.json({ comment: replyOf('mine', 9) }, { status: 201 });
    await openPost([commentOf('1', { replies: 2 })], { count: 3 });
    await press('Дидани ҷавобҳо (2)');
    await screen.findByText('text a');
    await userEvent.click(row('a').getByRole('button', { name: 'Ҷавоб додан' }));
    expect(document.activeElement).toBe(field('Ҷавоб ба karim'));
    await userEvent.type(field('Ҷавоб ба karim'), 'thanks');
    await userEvent.click(section().getAllByRole('button', { name: 'Нашр' }).at(-1)!);
    await screen.findByText('text mine');
    expect(server.sent).toEqual([{ what: 'POST /posts/7/comments', body: { text: 'thanks', parentId: '1' } }]);
    expect(section().queryByLabelText('Ҷавоб ба karim')).toBeNull();
    // The rest of the replies comes later and stands before mine, which is shown once.
    server.answers[`${REPLIES}?limit=10&cursor=next`] = part([replyOf('b', 2), replyOf('mine', 9)]);
    await press('Боз нишон деҳ');
    await screen.findByText('text b');
    expect(texts()).toEqual(['text 1', 'text a', 'text b', 'text mine']);
  });

  it('[009-AC20] the first reply appears under the comment', async () => {
    await openPost([commentOf('1')]);
    server.answers['POST /posts/7/comments'] = () => Response.json({ comment: replyOf('mine') }, { status: 201 });
    server.answers[REPLIES] = part([replyOf('mine')]);
    await press('Ҷавоб додан');
    await userEvent.type(field('Ҷавоб ба karim'), 'first');
    await userEvent.click(section().getAllByRole('button', { name: 'Нашр' }).at(-1)!);
    await screen.findByText('text mine');
    expect(button('Пинҳон кардан')).toBeDefined();
  });

  it('[009-AC4] the comment was deleted a moment ago: the text stays and the reason is shown', async () => {
    await openPost([commentOf('1')]);
    server.answers['POST /posts/7/comments'] = () => refuse(404, 'NOT_FOUND');
    await press('Ҷавоб додан');
    await userEvent.type(field('Ҷавоб ба karim'), 'late');
    await userEvent.click(section().getAllByRole('button', { name: 'Нашр' }).at(-1)!);
    expect((await section().findByRole('alert')).textContent).toBe('Ин коммент ё пост дигар нест.');
    expect(field('Ҷавоб ба karim').value).toBe('late');
    await press('Бекор кардан');
    expect(section().queryByLabelText('Ҷавоб ба karim')).toBeNull();
  });
});

describe('the form', () => {
  const sendButton = () => section().getByRole<HTMLButtonElement>('button', { name: 'Нашр' });

  it('[009-AC19] the counter appears when 50 letters or less are left', async () => {
    await openPost([]);
    expect(field().placeholder).toBe('Коммент илова кунед…');
    await userEvent.click(field());
    await userEvent.paste('a'.repeat(449));
    expect(section().queryByText(/ аз 500$/)).toBeNull();
    await userEvent.type(field(), 'b');
    expect(section().getByText('450 аз 500')).toBeDefined();
  });

  it('[009-AC19] the field grows with the text and is small again after sending', async () => {
    // jsdom does not draw the page. One letter is one pixel here.
    vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get').mockImplementation(function height(this: HTMLTextAreaElement) { return this.value.length; });
    server.answers['POST /posts/7/comments'] = () => Response.json({ comment: commentOf('mine') }, { status: 201 });
    await openPost([]);
    await userEvent.type(field(), 'hello');
    expect(field().style.height).toBe('5px');
    await userEvent.click(sendButton());
    await screen.findByText('text mine');
    expect(field().style.height).toBe('0px');
  });

  it('[009-AC19] the counter, empty and too long texts are not sent', async () => {
    await openPost([]);
    expect(sendButton().disabled).toBe(true);
    await userEvent.type(field(), '  {Enter} ');
    expect(sendButton().disabled).toBe(true);
    await userEvent.clear(field());
    await userEvent.click(field());
    await userEvent.paste(` ${'a'.repeat(500)} `);
    expect(section().getByText('500 аз 500')).toBeDefined();
    expect(sendButton().disabled).toBe(false);
    await userEvent.type(field(), 'b');
    expect(section().getByText('502 аз 500')).toBeDefined(); // the space is inside the text now
    expect(sendButton().disabled).toBe(true);
    expect(section().getByRole('alert').textContent).toBe('Матн хеле дароз аст');
    expect(sent()).toEqual([]);
  });

  it('[009-AC8] [009-AC20] the new comment is first, the form is empty, the number grows', async () => {
    await openPost([commentOf('1', { likes: 5 })], { count: 1 });
    server.answers['POST /posts/7/comments'] = () => {
      server.answers['GET /posts/7'] = () => Response.json({ post: postOf(2) });
      return Response.json({ comment: commentOf('mine') }, { status: 201 });
    };
    await userEvent.type(field(), 'hello');
    await userEvent.click(sendButton());
    await screen.findByText('text mine');
    expect(texts()).toEqual(['text mine', 'text 1']);
    expect(field().value).toBe('');
    expect(await section().findByRole('heading', { name: 'Комментҳо (2)' })).toBeDefined();
    expect(server.sent).toEqual([{ what: 'POST /posts/7/comments', body: { text: 'hello' } }]);
  });

  it('[009-AC20] a second press before the answer sends nothing', async () => {
    let answer: (response: Response) => void = () => {};
    server.answers['POST /posts/7/comments'] = () => new Promise((resolve) => { answer = resolve; });
    await openPost([]);
    await userEvent.type(field(), 'hello');
    const send = sendButton();
    send.click();
    send.click(); // at the same moment
    expect(await section().findByRole('button', { name: 'Фиристода мешавад' })).toBeDefined();
    expect(sent()).toHaveLength(1);
    answer(Response.json({ comment: commentOf('mine') }, { status: 201 }));
    await screen.findByText('text mine');
  });

  it('[009-AC21] an error keeps the text, a second try works', async () => {
    server.answers['POST /posts/7/comments'] = () => refuse(500, 'INTERNAL_ERROR');
    await openPost([]);
    await userEvent.type(field(), 'hello');
    await userEvent.click(sendButton());
    expect((await section().findByRole('alert')).textContent).toBe('Нашуд. Матн мемонад, аз нав кӯшиш кунед.');
    expect(field().value).toBe('hello');
    expect(texts()).toEqual([]);
    server.answers['POST /posts/7/comments'] = () => Response.json({ comment: commentOf('mine') }, { status: 201 });
    await userEvent.click(sendButton());
    await screen.findByText('text mine');
    expect(section().queryByRole('alert')).toBeNull();
  });

  it('[009-AC21] no answer: the person learns that the comment may exist, and sees it in the list', async () => {
    await openPost([]);
    server.answers['POST /posts/7/comments'] = () => {
      server.answers[LIST] = part([commentOf('mine')]);
      return noNetwork();
    };
    await userEvent.type(field(), 'hello');
    await userEvent.click(sendButton());
    expect((await section().findByRole('alert')).textContent).toContain('Шояд коммент аллакай навишта шудааст');
    await screen.findByText('text mine');
    expect(field().value).toBe('hello');
  });
});

describe('likes and deleting', () => {
  it('[009-AC10] a like and its removal change the number, the comment keeps its place', async () => {
    server.answers['PUT /comments/2/like'] = noContent;
    server.answers['DELETE /comments/2/like'] = noContent;
    await openPost([commentOf('1', { likes: 1 }), commentOf('2', { likes: 1 })]);
    const like = row('2').getByRole('button', { name: 'Like мондан (1)' });
    like.click();
    like.click(); // at the same moment
    await userEvent.click(await row('2').findByRole('button', { name: 'Like-ро гирифтан (2)' }));
    await row('2').findByRole('button', { name: 'Like мондан (1)' });
    expect(texts()).toEqual(['text 1', 'text 2']);
    expect(sent()).toEqual(['PUT /comments/2/like', 'DELETE /comments/2/like']);
  });

  it('[009-AC21] a like with an error keeps the old number', async () => {
    server.answers['PUT /comments/1/like'] = noNetwork;
    await openPost([commentOf('1')]);
    await press('Like мондан (0)');
    expect((await section().findByRole('alert')).textContent).toBe('Нашуд. Аз нав кӯшиш кунед.');
    expect(button('Like мондан (0)')).toBeDefined();
  });

  it('[009-AC11] [009-AC8] asks first, "cancel" does nothing, "yes" removes the comment and the number falls', async () => {
    server.answers['DELETE /comments/1'] = () => {
      server.answers['GET /posts/7'] = () => Response.json({ post: postOf(1) });
      return noContent();
    };
    await openPost([commentOf('1', { canDelete: true, replies: 1 }), commentOf('2')], { count: 3 });
    await pressDelete('1');
    expect(section().getByText(/Ҳамаи ҷавобҳояш ҳам нест мешаванд/)).toBeDefined();
    await press('Бекор кардан');
    expect(sent()).toEqual([]);
    await pressDelete('1');
    await press('Ҳа, нест кардан');
    await waitFor(() => expect(texts()).toEqual(['text 2']));
    expect(await section().findByRole('heading', { name: 'Комментҳо (1)' })).toBeDefined();
    expect(sent()).toEqual(['DELETE /comments/1']);
  });

  it('[009-AC11] a deleted reply leaves the comment and lowers its number', async () => {
    server.answers['GET /comments/1/replies'] = part([commentOf('a', { parentId: '1', canDelete: true }), commentOf('b', { parentId: '1' })]);
    server.answers['DELETE /comments/a'] = () => refuse(404, 'NOT_FOUND'); // the first answer was lost: it is deleted already
    await openPost([commentOf('1', { replies: 2 })]);
    await press('Дидани ҷавобҳо (2)');
    await screen.findByText('text a');
    await pressDelete('a');
    await press('Ҳа, нест кардан');
    await waitFor(() => expect(texts()).toEqual(['text 1', 'text b']));
    await press('Пинҳон кардан');
    expect(button('Дидани ҷавобҳо (1)')).not.toBeNull();
  });

  it('[009-AC21] deleting with an error keeps the comment', async () => {
    server.answers['DELETE /comments/1'] = noNetwork;
    await openPost([commentOf('1', { canDelete: true })]);
    await pressDelete('1');
    await press('Ҳа, нест кардан');
    await section().findByRole('alert');
    expect(texts()).toEqual(['text 1']);
  });

  it('[009-AC13] others have no delete button', async () => {
    await openPost([commentOf('1')]);
    await press('Амалҳо'); // "Report" is there (017)
    expect(button('Нест кардан')).toBeNull();
  });

  it('[009-AC11] "delete" is hidden inside the "…" button, a click beside it or Escape closes it', async () => {
    await openPost([commentOf('1', { canDelete: true })]);
    expect(button('Нест кардан')).toBeNull();
    await press('Амалҳо');
    expect(button('Нест кардан')).not.toBeNull();
    await userEvent.keyboard('{Escape}');
    expect(button('Нест кардан')).toBeNull();
    await press('Амалҳо');
    await userEvent.click(screen.getByTestId('comment-menu-backdrop'));
    expect(button('Нест кардан')).toBeNull();
    expect(sent()).toEqual([]);
  });
});

describe('a list that is still loading', () => {
  const REPLIES = 'GET /comments/1/replies';
  const reply = commentOf('a', { parentId: '1' });

  /** Opens the replies of comment 1. The first answer of the server never comes, the next ones do. */
  async function openSlowReplies() {
    let isFirst = true;
    server.answers[REPLIES] = () => {
      if (!isFirst) return part([reply])();
      isFirst = false;
      return new Promise(() => {});
    };
    await openPost([commentOf('1', { replies: 1, canDelete: true }), commentOf('2', { canDelete: true })]);
    await press('Дидани ҷавобҳо (1)');
    await screen.findByText('Комментҳо бор мешаванд');
  }
  async function expectReplies() {
    expect(await screen.findByText('text a')).toBeDefined();
    expect(section().queryByText('Комментҳо бор нашуданд')).toBeNull();
  }

  it('[009-AC9] [009-AC10] a like does not stop it', async () => {
    server.answers['PUT /comments/2/like'] = noContent;
    await openSlowReplies();
    await userEvent.click(row('2').getByRole('button', { name: 'Like мондан (0)' }));
    await row('2').findByRole('button', { name: 'Like-ро гирифтан (1)' });
    await expectReplies();
  });

  it('[009-AC9] [009-AC20] my new reply does not stop it', async () => {
    server.answers['POST /posts/7/comments'] = () => {
      server.answers[REPLIES] = part([reply, commentOf('mine', { parentId: '1' })]);
      return Response.json({ comment: commentOf('mine', { parentId: '1' }) }, { status: 201 });
    };
    await openSlowReplies();
    await userEvent.click(row('1').getByRole('button', { name: 'Ҷавоб додан' }));
    await userEvent.type(field('Ҷавоб ба karim'), 'thanks');
    await userEvent.click(section().getAllByRole('button', { name: 'Нашр' }).at(-1)!);
    await expectReplies();
    expect(texts()).toEqual(['text 1', 'text a', 'text mine', 'text 2']);
  });

  it('[009-AC9] [009-AC11] deleting another comment does not stop it', async () => {
    server.answers['DELETE /comments/2'] = noContent;
    await openSlowReplies();
    await pressDelete('2');
    await press('Ҳа, нест кардан');
    await waitFor(() => expect(section().queryByText('text 2')).toBeNull());
    await expectReplies();
  });
});

/** These letters exist only in Tajik. English must have no Cyrillic at all. */
const foreign = { ru: /[ӣӯҳҷқғ]/i, en: /[а-яёӣӯҳҷқғ]/i };

it.each([
  ['ru', 'Комментарии (1)', 'Ответить', 'Действия', 'Удалить'],
  ['en', 'Comments (1)', 'Reply', 'Actions', 'Delete'],
] as const)('[009-AC22] the comments and their errors in %s', async (language, title, reply, actions, remove) => {
  localStorage.setItem('lahza.lang', language);
  for (const what of ['POST /posts/7/comments', 'PUT /comments/1/like', 'DELETE /comments/1']) server.answers[what] = noNetwork;
  await openPost([commentOf('1', { canDelete: true, replies: 1 })]);
  const part = within(await screen.findByRole('region', { name: title }));
  await userEvent.type(part.getByRole('textbox'), 'hello');
  await userEvent.click(part.getByRole('button', { name: language === 'ru' ? 'Опубликовать' : 'Post' }));
  await userEvent.click(part.getByRole('button', { name: /лайк|Like/ }));
  await userEvent.click(part.getByRole('button', { name: actions }));
  await userEvent.click(part.getByRole('button', { name: remove }));
  await userEvent.click(part.getByRole('button', { name: /^(Да|Yes)/ }));
  await userEvent.click(part.getByRole('button', { name: reply }));
  await waitFor(() => expect(part.getAllByRole('alert').length).toBeGreaterThanOrEqual(3));
  const labels = [...screen.getByRole('region', { name: title }).querySelectorAll('[aria-label]')].map((element) => element.getAttribute('aria-label'));
  expect(screen.getByRole('region', { name: title }).textContent + labels.join(' ')).not.toMatch(foreign[language]);
});
