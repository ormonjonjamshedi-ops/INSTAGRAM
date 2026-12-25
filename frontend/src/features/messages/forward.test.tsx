// Sending a message to other chats and people.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { chatOf, listOf, messageOf, noContent, stubScroll } from '../../test/messages';
import { openSite } from '../../test/open-site';
import type { Message } from './api';

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer();
  stubScroll();
  server.answers['PUT /conversations/c1/read'] = noContent;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const card = (id: string, username: string) => ({ id, username, fullName: `Name ${username}`, avatarUrl: null });
const group = chatOf({ id: 'g1', person: null, group: { name: 'Дӯстон', photoUrl: null, memberCount: 3, isAdmin: false } });
const vera = chatOf({ id: 'c2', person: card('3', 'vera') });

async function openChat(messages: Message[] = [messageOf('m1', { text: 'the words' })]) {
  server.answers['GET /conversations/c1'] = () => Response.json({ conversation: chatOf() });
  server.answers['GET /conversations/c1/messages'] = listOf(messages);
  server.answers['GET /conversations?box=main'] = listOf([group, vera, chatOf({ id: 'c3', person: null, writing: 'GONE' })]);
  openSite('/messages/c1');
  await screen.findByLabelText('Паём нависед');
}
const dialog = () => within(screen.getByRole('dialog', { name: 'Фиристодан ба дигарӣ' }));
async function openForward() {
  await openChat();
  await userEvent.click(await screen.findByRole('button', { name: 'Фиристодан ба дигарӣ' }));
}
const pick = async (name: string) => userEvent.click(await dialog().findByRole('checkbox', { name: `Интихоб: ${name}` }));
const press = async (name: string) => userEvent.click(await dialog().findByRole('button', { name }));
const accept = (id: string) => { server.answers[`POST /conversations/${id}/messages`] = () => Response.json({ message: messageOf('x') }, { status: 201 }); };
const bodiesTo = (id: string) => server.sent.filter(({ what }) => what === `POST /conversations/${id}/messages`).map(({ body }) => body as { id: string });

describe('forwarding', () => {
  it('[033-AC8] goes to a group, to a chat and to a found person', async () => {
    server.answers['GET /search/people?q=sabo&limit=10'] = listOf([{ ...card('9', 'sabo'), followState: 'none' }]);
    server.answers['POST /conversations'] = () => Response.json({ conversation: chatOf({ id: 'new' }) });
    ['g1', 'c2', 'new'].forEach(accept);
    await openForward();
    await pick('Дӯстон');
    await pick('Name vera');
    expect(dialog().getAllByRole('checkbox')).toHaveLength(2); // nobody can write to a deleted account
    await userEvent.type(dialog().getByRole('searchbox'), 'sabo');
    await pick('sabo');
    await press('Фиристодан (3)');
    expect(await dialog().findByText('Паём фиристода шуд')).toBeDefined();
    for (const id of ['g1', 'c2', 'new']) expect(bodiesTo(id)).toEqual([{ id: expect.any(String), forwardId: 'm1' }]);
  });

  it('[033-AC8] five is the limit', async () => {
    await openChat();
    server.answers['GET /conversations?box=main'] = listOf(Array.from({ length: 6 }, (_, i) => chatOf({ id: `k${i}`, person: card(`k${i}`, `user${i}`) })));
    await userEvent.click(await screen.findByRole('button', { name: 'Фиристодан ба дигарӣ' }));
    for (const i of [0, 1, 2, 3, 4]) await pick(`Name user${i}`);
    expect(dialog().getByRole<HTMLInputElement>('checkbox', { name: 'Интихоб: Name user5' }).disabled).toBe(true);
    expect(dialog().getByText(/То 5/)).toBeDefined();
  });

  it('[033-AC10] [033-AC16] names those whom it has not reached, "again" sends only to them with the same id', async () => {
    accept('g1');
    server.answers['POST /conversations/c2/messages'] = noNetwork;
    await openForward();
    await pick('Дӯстон');
    await pick('Name vera');
    await press('Фиристодан (2)');
    expect((await dialog().findByRole('alert')).textContent).toContain('Name vera: Сервер ҷавоб надод');
    server.answers['POST /conversations/c2/messages'] = () => refuse(403, 'WAIT_FOR_ACCEPT');
    await press('Аз нав');
    expect((await dialog().findByRole('alert')).textContent).toContain('Аввал бояд паёми пештараатон қабул шавад');
    accept('c2');
    await press('Аз нав');
    expect(await dialog().findByText('Паём фиристода шуд')).toBeDefined();
    expect(bodiesTo('g1')).toHaveLength(1);
    expect(new Set(bodiesTo('c2').map(({ id }) => id)).size).toBe(1);
  });

  it('[033-AC8] a forwarded message has a mark', async () => {
    await openChat([messageOf('a', { isForwarded: true }), messageOf('b')]);
    expect(await screen.findAllByText('Фиристодашуда')).toHaveLength(1);
  });

  it('[033-AC9] a post that I cannot see has no such button', async () => {
    await openChat([messageOf('a', { kind: 'POST', text: null, post: null })]);
    await screen.findByText('Пост дастрас нест');
    expect(screen.queryByRole('button', { name: 'Фиристодан ба дигарӣ' })).toBeNull();
  });
});
