import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { anna, noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { stubLive } from '../../test/live';
import { chatOf, listOf, messageOf, noContent, stubScroll } from '../../test/messages';
import { openSite } from '../../test/open-site';

let server: ReturnType<typeof startFakeServer>;
let lines: ReturnType<typeof stubLive>;
let screenEdge: ReturnType<typeof stubScroll>;
beforeEach(() => {
  server = startFakeServer();
  screenEdge = stubScroll();
  lines = stubLive();
  vi.stubEnv('SERVER_ADDRESS', 'https://api.example');
  server.answers['POST /live/ticket'] = () => Response.json({ ticket: `ticket-${lines.length + 1}` });
  server.answers['PUT /conversations/c1/read'] = noContent;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const chat = () => within(screen.getByRole('region', { name: 'Сӯҳбат' }));
const tickets = () => server.sent.filter(({ what }) => what === 'POST /live/ticket').length;
const readings = () => server.sent.filter(({ what }) => what.endsWith('/read')).map(({ body }) => body);

function answerMessages(texts: string[], conversation = chatOf()) {
  server.answers['GET /conversations/c1'] = () => Response.json({ conversation });
  server.answers['GET /conversations/c1/messages'] = listOf(texts.map((text, i) => messageOf(text, { text, number: texts.length - i })));
}

/** Waits for the connection with this number and lets it in. */
async function lineIsReady(number = 1) {
  await waitFor(() => expect(lines).toHaveLength(number), { timeout: 4000 });
  lines.at(-1)!.open();
  return lines.at(-1)!;
}

async function openChat() {
  answerMessages(['first']);
  openSite('/messages/c1');
  await screen.findByText('first');
  return lineIsReady();
}

it('[013-AC24] the ticket goes as the first message, not in the address', async () => {
  const line = await openChat();
  expect(line.url).toBe('wss://api.example/api/live');
  expect(line.sent).toEqual(['ticket-1']);
});

it('[013-AC22] a signal brings the new message, a deleted one goes away, both without a reload', async () => {
  const line = await openChat();
  answerMessages(['second', 'first']);
  line.say({ type: 'changed', conversationId: 'c1' });
  expect(await chat().findByText('second')).toBeDefined();
  answerMessages(['second']);
  line.say({ type: 'changed', conversationId: 'c1' });
  await waitFor(() => expect(chat().queryByText('first')).toBeNull());
});

it('[013-AC22] scrolling up at the same moment does not stop the new message', async () => {
  const line = await openChat();
  let answer: (() => void) | undefined;
  server.answers['GET /conversations/c1/messages'] = listOf([messageOf('first', { text: 'first' })], '1');
  line.say({ type: 'changed', conversationId: 'c1' });
  await waitFor(() => expect(screenEdge.isWatching()).toBe(true));
  server.answers['GET /conversations/c1/messages?before=1'] = () => new Promise(() => {});
  server.answers['GET /conversations/c1/messages'] = () => new Promise((resolve) => {
    answer = () => resolve(listOf([messageOf('second', { text: 'second' })], '1')());
  });
  line.say({ type: 'changed', conversationId: 'c1' });
  await waitFor(() => expect(answer).toBeDefined());
  await act(async () => new Promise((done) => setTimeout(done, 20)));
  act(() => screenEdge.scrollUp());
  await act(async () => answer!());
  expect(await chat().findByText('second')).toBeDefined();
});

it('[013-AC22] a signal changes the number in the menu on any page', async () => {
  openSite('/reels');
  const line = await lineIsReady();
  server.answers['GET /conversations/counts'] = () => Response.json({ unread: 1, requests: 0 });
  line.say({ type: 'changed', conversationId: 'c7' });
  expect(await screen.findByText('Сӯҳбатҳои нахонда: 1')).toBeDefined();
});

it('[013-AC25] a message that comes into the open chat is read at once, "seen" comes by a signal', async () => {
  const line = await openChat();
  answerMessages(['second', 'first'], chatOf({ isUnread: true }));
  line.say({ type: 'changed', conversationId: 'c1' });
  await waitFor(() => expect(readings()).toEqual([{ number: 2 }]));

  server.answers['GET /conversations/c1'] = () => Response.json({ conversation: chatOf({ seenId: 'mine' }) });
  server.answers['GET /conversations/c1/messages'] = listOf([messageOf('mine', { isMine: true })]);
  line.say({ type: 'changed', conversationId: 'c1' });
  expect(await chat().findByText('Дида шуд')).toBeDefined();
});

it('[013-AC23] a broken connection comes back by itself and shows what came meanwhile', async () => {
  const line = await openChat();
  act(() => line.close());

  // Writing works without the connection.
  server.answers['POST /conversations/c1/messages'] = () => {
    const { id, text } = server.sent.at(-1)!.body as { id: string; text: string };
    const message = messageOf(id, { isMine: true, text, number: 50 });
    server.answers['GET /conversations/c1/messages'] = listOf([message, messageOf('first', { text: 'first' })]);
    return Response.json({ message }, { status: 201 });
  };
  await userEvent.type(chat().getByLabelText('Паём нависед'), 'without line{Enter}');
  expect(await chat().findByText('without line')).toBeDefined();

  answerMessages(['meanwhile', 'first']);
  await lineIsReady(2);
  expect(lines[1]!.sent).toEqual(['ticket-2']); // every connection needs its own ticket
  expect(await chat().findByText('meanwhile')).toBeDefined();
});

it('[013-AC23] while the server does not answer, the site tries again, but not too often', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  server.answers['POST /live/ticket'] = noNetwork;
  openSite('/reels');
  await waitFor(() => expect(tickets()).toBe(1));
  await act(() => vi.advanceTimersByTimeAsync(60_000));
  expect(tickets()).toBeGreaterThan(3);
  expect(tickets()).toBeLessThan(9);
  const before = tickets();
  act(() => void window.dispatchEvent(new Event('online'))); // the network is back: do not wait
  await waitFor(() => expect(tickets()).toBe(before + 1));
});

it('[013-AC24] a finished session gets no connection and opens the login page', async () => {
  server.answers['POST /live/ticket'] = () => {
    server.me = null;
    return refuse(401, 'UNAUTHENTICATED');
  };
  openSite('/reels');
  expect(await screen.findByRole('button', { name: 'Даромадан' })).toBeDefined();
  expect(lines).toHaveLength(0);
});

it('[013-AC29] the session has ended: the next user of this tab does not see my messages', async () => {
  const line = await openChat();
  server.me = null;
  server.answers['POST /live/ticket'] = () => refuse(401, 'UNAUTHENTICATED');
  line.close();
  await screen.findByRole('button', { name: 'Даромадан' }, { timeout: 4000 });
  server.answers['POST /auth/login'] = () => {
    server.me = { ...anna, id: '3', username: 'vera' };
    return Response.json({ user: server.me });
  };
  server.answers['POST /live/ticket'] = noNetwork;
  for (const what of ['GET /conversations/c1', 'GET /conversations/c1/messages']) server.answers[what] = () => new Promise(() => {});
  await userEvent.type(screen.getByLabelText('Email'), 'vera@example.com');
  await userEvent.type(screen.getByLabelText('Парол'), 'test-password');
  await userEvent.click(screen.getByRole('button', { name: 'Даромадан' }));
  await screen.findByRole('navigation');
  act(() => { window.history.replaceState(null, '', '/messages/c1'); window.dispatchEvent(new PopStateEvent('popstate')); });
  await screen.findByRole('region', { name: 'Сӯҳбат' });
  expect(screen.queryByText('first')).toBeNull();
});

it('[013-AC37] after logout the site does not connect again', async () => {
  server.answers['POST /auth/logout'] = () => {
    server.me = null;
    return noContent();
  };
  openSite('/reels');
  const line = await lineIsReady();
  await userEvent.click(screen.getByRole('button', { name: /Ҳанӯз|Бештар/ }));
  await userEvent.click(await screen.findByText('Баромадан'));
  await waitFor(() => expect(line.isClosed).toBe(true));
  const before = tickets();
  await new Promise((done) => setTimeout(done, 1500));
  expect(tickets()).toBe(before);
});
