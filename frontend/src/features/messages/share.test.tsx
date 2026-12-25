// "Share" under a post: copy the link or send the post to people.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { chatOf, listOf, messageOf } from '../../test/messages';
import { openSite } from '../../test/open-site';

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer();
  const author = { id: '9', username: 'vera', fullName: 'Vera', avatarUrl: null };
  server.answers['GET /posts/7'] = () => Response.json({ post: {
    id: '7', author, caption: 'text', hashtags: [], media: [], createdAt: '2026-12-24T10:00:00.000Z', editedAt: null,
    counts: { likes: 0, comments: 0, reposts: 0 }, viewer: { liked: false, saved: false, reposted: false, canRepost: true, isOwner: false },
  } });
  server.answers['GET /users/anna/following'] = listOf(people(12));
  server.answers['POST /conversations'] = () => {
    const { userId } = server.sent.at(-1)!.body as { userId: string };
    return Response.json({ conversation: chatOf({ id: `chat-${userId}` }) });
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const people = (count: number) => Array.from({ length: count }, (_, i) =>
  ({ id: `p${i + 1}`, username: `user${i + 1}`, fullName: `User ${i + 1}`, avatarUrl: null, followState: 'following' }));
const dialog = () => within(screen.getByRole('dialog', { name: 'Мубодила' }));
const pick = async (...names: string[]) => {
  for (const name of names) await userEvent.click(await dialog().findByRole('checkbox', { name: `Интихоб: ${name}` }));
};
const press = async (name: string) => userEvent.click(await dialog().findByRole('button', { name }));
const bodiesTo = (id: string) => server.sent.filter(({ what }) => what === `POST /conversations/chat-${id}/messages`).map(({ body }) => body as { id: string; postId: string });
const accept = (id: string) => { server.answers[`POST /conversations/chat-${id}/messages`] = () => Response.json({ message: messageOf('x') }, { status: 201 }); };

async function openShare() {
  openSite('/p/7');
  await userEvent.click(await screen.findByRole('button', { name: 'Мубодила' }));
}

it('[013-AC13] sends the post to several people', async () => {
  [accept('p1'), accept('p2')];
  await openShare();
  expect(dialog().getByRole('button', { name: 'Линкро нусха кардан' })).toBeDefined();
  expect(dialog().queryByRole('button', { name: /^Фиристодан/ })).toBeNull();
  await pick('user1', 'user2', 'user3');
  await pick('user3'); // not to him
  await press('Фиристодан (2)');
  expect(await dialog().findByText('Пост фиристода шуд')).toBeDefined();
  expect(bodiesTo('p1')).toEqual([{ id: expect.any(String), postId: '7' }]);
  expect(bodiesTo('p2')).toEqual([{ id: expect.any(String), postId: '7' }]);
  expect(bodiesTo('p3')).toEqual([]);
});

it('[013-AC13] a chosen person stays chosen while I search for another one, ten is the limit', async () => {
  server.answers['GET /search/people?q=zara&limit=10'] = listOf([{ ...people(1)[0]!, id: 'z', username: 'zara' }]);
  await openShare();
  await pick(...people(9).map((person) => person.username));
  await userEvent.type(dialog().getByLabelText('Ҷустуҷӯи одам'), 'zara');
  await pick('zara');
  await userEvent.clear(dialog().getByLabelText('Ҷустуҷӯи одам'));
  const eleventh = await dialog().findByRole<HTMLInputElement>('checkbox', { name: 'Интихоб: user11' });
  expect(eleventh.disabled).toBe(true);
  expect(dialog().getByText('То 10 одам интихоб кардан мумкин аст')).toBeDefined();
  expect(dialog().getByRole('button', { name: 'Фиристодан (10)' })).toBeDefined();
});

it('[013-AC36] says who did not get it, "again" goes only to them and with the same message', async () => {
  accept('p1');
  server.answers['POST /conversations/chat-p2/messages'] = () => refuse(403, 'WAIT_FOR_ACCEPT');
  server.answers['POST /conversations/chat-p3/messages'] = noNetwork;
  await openShare();
  await pick('user1', 'user2', 'user3');
  await press('Фиристодан (3)');
  const alert = within(await dialog().findByRole('alert'));
  expect(alert.getByText(/user2: Аввал бояд паёми пештараатон қабул шавад/)).toBeDefined();
  expect(alert.getByText(/user3: Сервер ҷавоб надод/)).toBeDefined();
  expect(alert.queryByText(/user1/)).toBeNull();

  accept('p3');
  await press('Аз нав');
  await waitFor(() => expect(bodiesTo('p3')).toHaveLength(2));
  expect(bodiesTo('p3')[0]).toEqual(bodiesTo('p3')[1]);
  await waitFor(() => expect(dialog().getByRole('alert').textContent).not.toContain('user3'));
  expect(bodiesTo('p1')).toHaveLength(1);
  accept('p2');
  await press('Аз нав');
  expect(await dialog().findByText('Пост фиристода шуд')).toBeDefined();
});

it('[013-AC36] a deleted account does not stop the others', async () => {
  accept('p2');
  const openChat = server.answers['POST /conversations']!;
  server.answers['POST /conversations'] = () => ((server.sent.at(-1)!.body as { userId: string }).userId === 'p1' ? refuse(404, 'NOT_FOUND') : openChat());
  await openShare();
  await pick('user1', 'user2');
  await press('Фиристодан (2)');
  expect((await dialog().findByRole('alert')).textContent).toContain('user1: Ин сӯҳбат дигар дастрас нест');
  expect(bodiesTo('p2')).toHaveLength(1);
});
