// "Is writing…" and the @names in messages.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { startFakeServer } from '../../test/fake-server';
import { stubLive } from '../../test/live';
import { chatOf, listOf, messageOf, noContent, stubScroll } from '../../test/messages';
import { openSite } from '../../test/open-site';
import type { Conversation, Message } from './api';

let server: ReturnType<typeof startFakeServer>;
let lines: ReturnType<typeof stubLive>;
beforeEach(() => {
  server = startFakeServer();
  stubScroll();
  lines = stubLive();
  vi.stubEnv('SERVER_ADDRESS', 'https://api.example');
  server.answers['POST /live/ticket'] = () => Response.json({ ticket: 'ticket' });
  server.answers['PUT /conversations/c1/read'] = noContent;
  server.answers['POST /conversations/c1/typing'] = noContent;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const card = (id: string, username: string) => ({ id, username, fullName: `Name ${username}`, avatarUrl: null, isAdmin: false });
const typed = () => server.sent.filter(({ what }) => what.endsWith('/typing')).length;

/** The clock stands still from now on, only the test moves it. */
async function openChat(conversation: Conversation = chatOf(), messages: Message[] = [messageOf('first')]) {
  server.answers['GET /conversations/c1'] = () => Response.json({ conversation });
  server.answers['GET /conversations/c1/messages'] = listOf(messages);
  openSite('/messages/c1');
  const field = await screen.findByLabelText('Паём нависед');
  await waitFor(() => expect(lines).toHaveLength(1));
  lines[0]!.open();
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  return { line: lines[0]!, field };
}
/** The memory of the site tells the page a moment later. */
async function say(line: (typeof lines)[number], message: object) {
  line.say(message);
  await pass(5);
}
const pass = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));

describe('"is writing"', () => {
  it('[033-AC1] stands in the open chat and goes away after 5 seconds', async () => {
    const { line } = await openChat();
    await say(line, { type: 'typing', conversationId: 'other', userId: '2' });
    expect(screen.queryByText('менависад…')).toBeNull();
    await say(line, { type: 'typing', conversationId: 'c1', userId: '2' });
    expect(screen.getByText('менависад…')).toBeDefined();
    await pass(3000);
    await say(line, { type: 'typing', conversationId: 'c1', userId: '2' }); // still writing
    await pass(4000);
    expect(screen.getByText('менависад…')).toBeDefined();
    await pass(1100);
    expect(screen.queryByText('менависад…')).toBeNull();
  });

  it('[033-AC1] goes away when the message comes', async () => {
    const { line } = await openChat();
    await say(line, { type: 'typing', conversationId: 'c1', userId: '2' });
    expect(screen.getByText('менависад…')).toBeDefined();
    await say(line, { type: 'changed', conversationId: 'c1' });
    expect(screen.queryByText('менависад…')).toBeNull();
  });

  it('[033-AC1] has the names of the people in a group', async () => {
    server.answers['GET /conversations/c1/members'] = listOf([card('2', 'bobur'), card('3', 'vera')]);
    const { line } = await openChat(chatOf({ person: null, group: { name: 'Дӯстон', photoUrl: null, memberCount: 3, isAdmin: false } }));
    await say(line, { type: 'typing', conversationId: 'c1', userId: '2' });
    await pass(50); // the names come from the server
    expect(screen.getByText('Name bobur менависад…')).toBeDefined();
    await say(line, { type: 'typing', conversationId: 'c1', userId: '3' });
    expect(screen.getByText('Name bobur, Name vera менависанд…')).toBeDefined();
  });

  it('[033-AC1] [033-AC2] my letters tell the server at most once in 3 seconds, without the text', async () => {
    const { field } = await openChat();
    const type = (value: string) => fireEvent.change(field, { target: { value } });
    type('S');
    type('Sa');
    expect(typed()).toBe(1);
    expect(server.sent.at(-1)!.body).toBeUndefined();
    await pass(3100);
    type('Sal');
    expect(typed()).toBe(2);
    await pass(3100);
    type(''); // everything is deleted: I am not writing
    expect(typed()).toBe(2);
  });
});

it('[033-AC3] @names in messages are links to profiles, an email is not', async () => {
  await openChat(chatOf(), [
    messageOf('2', { text: 'ба @Vera.k нигар' }),
    messageOf('1', { isMine: true, text: '@sabo, ali@mail.com #субҳ' }),
  ]);
  const chat = within(screen.getByRole('region', { name: 'Сӯҳбат' }));
  expect(chat.getByRole('link', { name: '@Vera.k' }).getAttribute('href')).toBe('/u/vera.k');
  expect(chat.getByRole('link', { name: '@sabo' }).getAttribute('href')).toBe('/u/sabo');
  expect(chat.queryByRole('link', { name: /mail|#/ })).toBeNull();
});
