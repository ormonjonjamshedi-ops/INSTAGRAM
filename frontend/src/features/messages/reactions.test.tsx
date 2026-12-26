// Reactions to messages: choosing, two presses, a long press, who has put them, and errors.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeDialog } from '../../test/fake-dialog';
import { anna, noNetwork, startFakeServer } from '../../test/fake-server';
import { chatOf, listOf, messageOf, noContent, stubScroll } from '../../test/messages';
import en from '../../locales/en/messages.json';
import ru from '../../locales/ru/messages.json';
import tg from '../../locales/tg/messages.json';
import { openSite } from '../../test/open-site';
import type { Conversation, Message, Reaction } from './api';
import { allEmojis } from './emojis';

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer();
  stubScroll();
  fakeDialog();
  server.answers['PUT /messages/m/reaction'] = noContent;
  server.answers['DELETE /messages/m/reaction'] = noContent;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const bobur = { id: '2', username: 'bobur', fullName: 'Bobur Aliev', avatarUrl: null };
const his = (emoji: string): Reaction => ({ emoji, isMine: false, user: bobur });
const mine = (emoji: string): Reaction => ({ emoji, isMine: true, user: { id: anna.id, username: anna.username, fullName: anna.fullName, avatarUrl: null } });
const photo = { id: 'a', kind: 'IMAGE' as const, url: '/api/media/a', width: 100, height: 80, durationSec: null };

const chat = () => within(screen.getByRole('region', { name: 'Сӯҳбат' }));
const row = () => within(screen.getByRole('dialog', { name: 'Реаксия гузоштан' }));
const label = () => chat().queryByRole('button', { name: /^Реаксияҳо/ })?.textContent ?? null;
const sent = () => server.sent.filter(({ what }) => what.includes('/reaction')).map(({ what, body }) => [what.split(' ')[0], (body as { emoji?: string } | undefined)?.emoji]);
const openRow = async () => userEvent.click(chat().getByRole('button', { name: 'Реаксия гузоштан' }));

async function openChat(changes: Partial<Message> = {}, talk: Partial<Conversation> = {}) {
  server.answers['GET /conversations/c1'] = () => Response.json({ conversation: chatOf(talk) });
  server.answers['GET /conversations/c1/messages'] = listOf([messageOf('m', changes)]);
  openSite('/messages/c1');
  await screen.findByRole('region', { name: 'Сӯҳбат' });
  await chat().findByRole('listitem');
}

describe('choosing', () => {
  it('[029-AC6] the row has six emojis, "+" opens the big list', async () => {
    await openChat();
    await openRow();
    const names = () => row().getAllByRole('button').map((one) => one.textContent);
    expect(names()).toEqual(['❤️', '😂', '😮', '😢', '😡', '👍', '']);
    await userEvent.click(row().getByRole('button', { name: 'Дигар эмодзиҳо' }));
    expect(names()).toEqual(allEmojis);
    await userEvent.click(row().getByRole('button', { name: '🔥' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(sent()).toEqual([['PUT', '🔥']]));
  });

  it('[029-AC6] every emoji of the list is one emoji and stands there once', () => {
    expect(allEmojis.filter((one) => !/^\p{RGI_Emoji}$/v.test(one))).toEqual([]);
    expect(new Set(allEmojis).size).toBe(allEmojis.length);
  });

  it('[029-AC7] it is seen at once; another one takes its place; the same one takes it away', async () => {
    server.answers['PUT /messages/m/reaction'] = () => new Promise(() => {});
    await openChat();
    await openRow();
    await userEvent.click(row().getByRole('button', { name: '😂' }));
    await waitFor(() => expect(label()).toBe('😂')); // the server has not answered yet
    cleanup();

    server.answers['PUT /messages/m/reaction'] = noContent;
    await openChat({ reactions: [his('👍'), mine('😂')] });
    expect(label()).toBe('👍 😂2');
    server.answers['GET /conversations/c1/messages'] = listOf([messageOf('m', { reactions: [his('👍'), mine('😮')] })]);
    await openRow();
    expect(row().getByRole('button', { name: '😂' }).getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(row().getByRole('button', { name: '😮' }));
    await waitFor(() => expect(label()).toBe('👍 😮2'));
    await openRow();
    await userEvent.click(row().getByRole('button', { name: '😮' }));
    await waitFor(() => expect(sent().at(-1)).toEqual(['DELETE', undefined]));
  });

  it('[029-AC6] a long press of a finger opens the row, a moving finger does not', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await openChat();
    const text = chat().getByText('text m');
    const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
    fireEvent.pointerDown(text, { pointerType: 'touch', clientX: 10, clientY: 10 });
    fireEvent.pointerMove(text, { pointerType: 'touch', clientX: 10, clientY: 60 });
    await wait(600);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.pointerDown(text, { pointerType: 'touch', clientX: 10, clientY: 10 });
    await wait(600);
    expect(row().getAllByRole('button')).toHaveLength(7);
    fireEvent.click(screen.getByRole('dialog')); // the same finger goes up
    expect(screen.queryByRole('dialog')).not.toBeNull();
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole('dialog')); // a new press outside
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('[029-AC11] a request has no reactions until it is accepted', async () => {
    await openChat({}, { isRequest: true });
    expect(chat().queryByRole('button', { name: 'Реаксия гузоштан' })).toBeNull();
    await userEvent.dblClick(chat().getByText('text m'));
    expect(sent()).toEqual([]);
  });
});

describe('two presses', () => {
  it('[029-AC8] put a heart on a text and take it away', async () => {
    await openChat();
    await userEvent.dblClick(chat().getByText('text m'));
    await waitFor(() => expect(sent()).toEqual([['PUT', '❤️']]));
    cleanup();
    await openChat({ reactions: [mine('❤️')] });
    await userEvent.dblClick(chat().getByText('text m'));
    await waitFor(() => expect(sent().at(-1)).toEqual(['DELETE', undefined]));
  });

  it('[029-AC8] a photo: two presses put a heart, one opens it', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await openChat({ kind: 'FILE', text: null, file: photo });
    const picture = chat().getByRole('img', { name: 'Сурат' });
    await userEvent.dblClick(picture);
    await waitFor(() => expect(sent()).toEqual([['PUT', '❤️']]));
    expect(open).not.toHaveBeenCalled();
    await userEvent.click(picture);
    await waitFor(() => expect(open).toHaveBeenCalledWith(expect.stringContaining('/api/media/a'), '_blank', 'noreferrer'));
    expect(sent()).toHaveLength(1);
  });

  it('[029-AC8] a video has its own presses', async () => {
    await openChat({ kind: 'FILE', text: null, file: { ...photo, kind: 'VIDEO' } });
    await userEvent.dblClick(chat().getByLabelText('Видео'));
    expect(sent()).toEqual([]);
  });
});

describe('who and errors', () => {
  it('[029-AC9] the list shows the people, I take my own away there', async () => {
    await openChat({ reactions: [his('👍'), mine('😂')] });
    await userEvent.click(chat().getByRole('button', { name: 'Реаксияҳо: 👍 😂' }));
    const people = within(screen.getByRole('dialog', { name: 'Реаксияҳо' }));
    expect(people.getAllByRole('listitem').map((one) => one.textContent)).toEqual([
      'Bobur Alievbobur👍', `${anna.fullName}${anna.username}😂Гирифтан`,
    ]);
    await userEvent.click(people.getByRole('button', { name: 'Гирифтан' }));
    await waitFor(() => expect(sent()).toEqual([['DELETE', undefined]]));
  });

  it('[029-AC13] an error brings the old reaction back and says so', async () => {
    server.answers['PUT /messages/m/reaction'] = noNetwork;
    await openChat({ reactions: [mine('😂')] });
    server.answers['GET /conversations/c1/messages'] = noNetwork;
    await openRow();
    await userEvent.click(row().getByRole('button', { name: '👍' }));
    expect(await chat().findByText('Реаксия нарафт. Аз нав кӯшиш кунед.')).toBeDefined();
    expect(label()).toBe('😂');
  });

  it('[029-AC7] an older server without reactions breaks nothing', async () => {
    await openChat({ reactions: undefined });
    expect(chat().getByText('text m')).toBeDefined();
    expect(label()).toBeNull();
  });
});

it('[029-AC14] all three languages have the same words of messages', () => {
  const keys = (part: object, path = ''): string[] =>
    Object.entries(part).flatMap(([key, value]) => (typeof value === 'object' ? keys(value, `${path}${key}.`) : `${path}${key}`)).sort();
  expect(keys(tg)).toEqual(expect.arrayContaining(['loudness', 'voiceSilent', 'reactions.choose', 'reactions.failed']));
  expect(keys(ru)).toEqual(keys(tg));
  expect(keys(en)).toEqual(keys(tg));
});
