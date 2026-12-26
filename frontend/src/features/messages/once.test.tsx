// Choosing "many times" or "once" for a photo, and opening a file that can be seen only once.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeCanvas, photo } from '../../test/fake-canvas';
import { fakeDialog } from '../../test/fake-dialog';
import { noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { chatOf, listOf, messageOf, noContent, stubScroll } from '../../test/messages';
import { openSite } from '../../test/open-site';
import en from '../../locales/en/messages.json';
import ru from '../../locales/ru/messages.json';
import tg from '../../locales/tg/messages.json';
import type { Conversation, Message } from './api';

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer();
  stubScroll();
  fakeCanvas();
  fakeDialog();
  let count = 0;
  server.answers['POST /media'] = () => Response.json({ media: { id: `file${(count += 1)}`, url: `/api/media/file${count}` } }, { status: 201 });
  server.answers['POST /conversations/c1/messages'] = () => {
    const { id } = server.sent.at(-1)!.body as { id: string };
    return Response.json({ message: once(id, { isMine: true }) }, { status: 201 });
  };
  server.answers['PUT /conversations/c1/read'] = noContent;
  URL.createObjectURL = () => 'blob:secret';
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const once = (id: string, changes: Partial<Message> = {}, state: Partial<NonNullable<Message['once']>> = {}): Message =>
  messageOf(id, { kind: 'FILE', text: null, once: { kind: 'IMAGE', isOpened: false, viewCount: 0, ...state }, ...changes });
const group = { person: null, group: { name: 'Дӯстон', photoUrl: null, memberCount: 3, isAdmin: false } };

async function openChat(messages: Message[] = [], changes: Partial<Conversation> = {}) {
  server.answers['GET /conversations/c1'] = () => Response.json({ conversation: chatOf(changes) });
  server.answers['GET /conversations/c1/messages'] = listOf(messages);
  openSite('/messages/c1');
  await screen.findByLabelText('Паём нависед');
}
const chat = () => within(screen.getByRole('region', { name: 'Сӯҳбат' }));
const press = async (name: string) => userEvent.click(await chat().findByRole('button', { name }));
const choose = (...files: File[]) => fireEvent.change(chat().getByLabelText('Сурат ё видео'), { target: { files } });
const radio = (name: string) => chat().getByRole<HTMLInputElement>('radio', { name });
const bodies = (what = 'POST /conversations/c1/messages') => server.sent.filter((one) => one.what === what).map(({ body }) => body);
const opens = () => bodies('POST /messages/m1/open') as { openId: string }[];

describe('before sending', () => {
  it.each([['a talk of two', {}], ['a group', group]])('[033-AC11] in %s a file waits for "send", "many times" is chosen first', async (_where, changes) => {
    await openChat([], changes);
    choose(photo('png', 100, 'one.png'), photo('png', 100, 'two.png'));
    expect(await chat().findByRole('listitem', { name: 'two.png' })).toBeDefined();
    await waitFor(() => expect(bodies('POST /media?width=1440&height=720')).toHaveLength(2)); // it is loaded at once
    expect([radio('Бисёр бор').checked, radio('1 бор').checked]).toEqual([true, false]);
    expect(bodies()).toEqual([]);
    await press('Фиристодан (2)');
    await waitFor(() => expect(bodies()).toHaveLength(2));
    expect(bodies()).toEqual([{ id: expect.any(String), mediaId: 'file1' }, { id: expect.any(String), mediaId: 'file2' }]);
    expect(chat().queryByRole('radio')).toBeNull();
  });

  it('[033-AC11] "once" goes to the server, for the next file "many times" is chosen again', async () => {
    await openChat();
    choose(photo());
    await userEvent.click(await chat().findByRole('radio', { name: '1 бор' }));
    await press('Фиристодан (1)');
    await waitFor(() => expect(bodies()).toEqual([{ id: expect.any(String), mediaId: 'file1', isOnce: true }]));
    choose(photo());
    await chat().findByRole('button', { name: 'Фиристодан (1)' });
    expect(radio('Бисёр бор').checked).toBe(true);
  });

  it('[033-AC11] a chosen file can be taken away', async () => {
    await openChat();
    choose(photo('png', 100, 'one.png'));
    await press('Гирифтан: one.png');
    expect(chat().queryByRole('radio')).toBeNull();
    expect(bodies()).toEqual([]);
  });

  it('[033-AC12] [033-AC16] my file that did not go shows no picture and keeps "once"', async () => {
    server.answers['POST /conversations/c1/messages'] = noNetwork;
    await openChat();
    choose(photo());
    await userEvent.click(await chat().findByRole('radio', { name: '1 бор' }));
    await press('Фиристодан (1)');
    await chat().findByText('Сервер ҷавоб надод');
    expect(chat().queryByRole('img', { name: 'Сурат' })).toBeNull();
    await press('Аз нав');
    await waitFor(() => expect(bodies()).toHaveLength(2));
    expect(bodies()[0]).toEqual(bodies()[1]);
    expect(bodies()[1]).toMatchObject({ isOnce: true });
  });
});

describe('opening', () => {
  const file = (type = 'image/png') => () => new Response(new Blob(['bytes'], { type }), { headers: { 'Content-Type': type } });
  const viewer = () => within(screen.getByRole('dialog', { name: /1 бор/ }));

  it('[033-AC12] before it there is only a button, without a picture', async () => {
    await openChat([once('m1')]);
    expect(await chat().findByRole('button', { name: 'Дидан: Сурат, 1 бор' })).toBeDefined();
    expect(chat().queryByRole('img', { name: 'Сурат' })).toBeNull();
    expect(document.querySelector('[src*="/api/media/file"], video')).toBeNull();
    expect(chat().queryByRole('button', { name: 'Фиристодан ба дигарӣ' })).toBeNull();
    expect(opens()).toEqual([]);
  });

  it('[033-AC13] a press shows it over the whole page, after closing it cannot be opened', async () => {
    await openChat([once('m1')]);
    server.answers['POST /messages/m1/open'] = file();
    await press('Дидан: Сурат, 1 бор');
    expect((await viewer().findByRole('img', { name: 'Сурат' })).getAttribute('src')).toBe('blob:secret');
    expect(opens()).toEqual([{ openId: expect.any(String) }]);
    server.answers['GET /conversations/c1/messages'] = listOf([once('m1', {}, { isOpened: true })]);
    await userEvent.click(viewer().getByRole('button', { name: 'Пӯшидан' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:secret'); // the page forgets the picture
    expect(await chat().findByText('Дида шуд')).toBeDefined();
    expect(chat().queryByRole('button', { name: /^Дидан/ })).toBeNull();
  });

  it('[033-AC13] a video plays there', async () => {
    await openChat([once('m1', {}, { kind: 'VIDEO' })]);
    server.answers['POST /messages/m1/open'] = file('video/mp4');
    await press('Дидан: Видео, 1 бор');
    expect((await viewer().findByLabelText<HTMLVideoElement>('Видео')).controls).toBe(true);
  });

  it('[033-AC16] without an answer it is not "seen": "again" uses the same number', async () => {
    await openChat([once('m1')]);
    server.answers['POST /messages/m1/open'] = noNetwork;
    await press('Дидан: Сурат, 1 бор');
    expect((await viewer().findByRole('alert')).textContent).toContain('Сервер ҷавоб надод');
    // The server has counted it, but its answer was lost.
    server.answers['GET /conversations/c1/messages'] = listOf([once('m1', {}, { isOpened: true })]);
    await userEvent.click(viewer().getByRole('button', { name: 'Пӯшидан' }));
    server.answers['POST /messages/m1/open'] = file();
    await press('Дидан: Сурат, 1 бор');
    expect(await viewer().findByRole('img', { name: 'Сурат' })).toBeDefined();
    expect(opens()).toHaveLength(2);
    expect(opens()[0]).toEqual(opens()[1]);
  });

  it('[033-AC13] opened on another device a moment ago', async () => {
    await openChat([once('m1')]);
    server.answers['POST /messages/m1/open'] = () => refuse(410, 'ONCE_USED');
    await press('Дидан: Сурат, 1 бор');
    expect((await viewer().findByRole('alert')).textContent).toContain('Ин файл аллакай кушода шудааст');
    expect(viewer().queryByRole('button', { name: 'Аз нав' })).toBeNull();
    server.answers['GET /conversations/c1/messages'] = listOf([once('m1', {}, { isOpened: true })]);
    await userEvent.click(viewer().getByRole('button', { name: 'Пӯшидан' }));
    expect(await chat().findByText('Дида шуд')).toBeDefined();
  });
});

describe('what the sender sees', () => {
  it.each([
    ['nobody has opened it', {}, 0, 'Фиристода шуд'], ['the other person has', {}, 1, 'Дида шуд'],
    ['nobody in a group', group, 0, 'Фиристода шуд'], ['two in a group', group, 2, 'Дида шуд: 2'],
  ])('[033-AC15] %s', async (_when, changes, viewCount, state) => {
    await openChat([once('m1', { isMine: true }, { viewCount })], changes);
    expect(await chat().findByText(state)).toBeDefined();
    expect(chat().getByText('Сурат, 1 бор')).toBeDefined();
    expect(chat().queryByRole('button', { name: /^Дидан/ })).toBeNull();
  });
});

it('[033-AC12] the list names it without opening', async () => {
  server.answers['GET /conversations?box=main'] = listOf([chatOf({ last: once('m1', {}, { kind: 'VIDEO' }) })]);
  openSite('/messages');
  expect(await screen.findByText('Видео, 1 бор')).toBeDefined();
});

describe('without a mouse and in three languages', () => {
  it('[033-AC17] "once" can be chosen and sent from the keyboard', async () => {
    await openChat();
    choose(photo());
    (await chat().findByRole('radio', { name: 'Бисёр бор' })).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(radio('1 бор').checked).toBe(true);
    await userEvent.tab();
    expect(document.activeElement?.textContent).toBe('Фиристодан (1)');
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(bodies()).toEqual([{ id: expect.any(String), mediaId: 'file1', isOnce: true }]));
  });

  it.each(['typing', 'chatMenu', 'forward', 'once'] as const)('[033-AC17] "%s" has its own words in every language', (part) => {
    const [first, ...others] = [tg, ru, en].map((language) => language[part] as Record<string, string>);
    for (const other of others) {
      expect(Object.keys(other)).toEqual(Object.keys(first!));
      for (const [key, text] of Object.entries(other)) expect(text, key).not.toBe(first![key]);
    }
  });
});
