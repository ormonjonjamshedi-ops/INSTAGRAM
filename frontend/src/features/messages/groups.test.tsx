import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { anna, noNetwork, refuse, startFakeServer } from '../../test/fake-server';
import { chatOf, listOf, messageOf, noContent, stubScroll } from '../../test/messages';
import { address, openSite } from '../../test/open-site';
import type { Group, Message } from './api';

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  server = startFakeServer();
  stubScroll();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

const card = (id: string, username: string) => ({ id, username, fullName: `Name ${username}`, avatarUrl: null });
const [bobur, vera] = [card('2', 'bobur'), card('3', 'vera')];
const me = { id: anna.id, username: anna.username, fullName: anna.fullName, avatarUrl: null };
const groupOf = (changes: Partial<Group> = {}) => chatOf({
  person: null, group: { name: 'Дӯстон', photoUrl: null, memberCount: 3, isAdmin: true, ...changes },
});
const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }));
const pick = async (name: string) => userEvent.click(await screen.findByRole('checkbox', { name: `Интихоб: ${name}` }));
const dialog = () => within(screen.getByRole('dialog'));
const last = () => server.sent.at(-1)!;
const event = (kind: Message['event'], changes: Partial<Message> = {}) => messageOf(`e${kind}${changes.isMine}`, { kind: 'EVENT', event: kind, text: null, sender: bobur, target: null, ...changes });

async function openGroup(changes: Partial<Group> = {}, messages: Message[] = []) {
  server.answers['GET /conversations/c1'] = () => Response.json({ conversation: groupOf(changes) });
  server.answers['GET /conversations/c1/messages'] = listOf(messages);
  server.answers['GET /conversations/c1/members'] = listOf([{ ...me, isAdmin: changes.isAdmin !== false }, { ...bobur, isAdmin: changes.isAdmin === false }, { ...vera, isAdmin: false }]);
  server.answers['PUT /conversations/c1/read'] = noContent;
  openSite('/messages/c1');
  await screen.findByRole('button', { name: /Дӯстон/ });
}
async function openWindow(changes: Partial<Group> = {}) {
  await openGroup(changes);
  await press(/Дӯстон/);
  await dialog().findByText('vera');
}
async function openNewGroup() {
  server.answers['GET /users/anna/following'] = listOf([bobur, vera]);
  openSite('/messages');
  await press('Паёми нав');
  await press('Гурӯҳи нав');
}

describe('a new group', () => {
  it('[031-AC1] [031-AC2] needs a name and two people, then opens the chat', async () => {
    await openNewGroup();
    const make = await screen.findByRole<HTMLButtonElement>('button', { name: 'Сохтани гурӯҳ' });
    await pick('bobur');
    await userEvent.type(screen.getByLabelText('Номи гурӯҳ'), '  ');
    await pick('vera');
    expect(make.disabled).toBe(true); // no name yet
    await userEvent.type(screen.getByLabelText('Номи гурӯҳ'), 'Дӯстон');
    await press('Гирифтан: vera');
    expect(make.disabled).toBe(true); // one person is not enough
    await pick('vera');

    server.answers['POST /conversations/groups'] = () => Response.json({ conversation: groupOf() }, { status: 201 });
    server.answers['GET /conversations/c1'] = () => Response.json({ conversation: groupOf() });
    server.answers['GET /conversations/c1/messages'] = listOf([]);
    await press('Сохтани гурӯҳ');
    await waitFor(() => expect(address()).toBe('/messages/c1'));
    expect(last()).toEqual({ what: 'POST /conversations/groups', body: { id: expect.any(String), name: 'Дӯстон', userIds: ['2', '3'] } });
  });

  it('[031-AC15] keeps everything after a failure and sends the same id again', async () => {
    await openNewGroup();
    await userEvent.type(await screen.findByLabelText('Номи гурӯҳ'), 'Дӯстон');
    await pick('bobur');
    await pick('vera');
    server.answers['POST /conversations/groups'] = noNetwork;
    await press('Сохтани гурӯҳ');
    expect((await screen.findByRole('alert')).textContent).toBe('Сервер ҷавоб надод. Аз нав кӯшиш кунед.');
    server.answers['POST /conversations/groups'] = () => refuse(404, 'NOT_FOUND');
    await press('Сохтани гурӯҳ');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/дастрас нест/));
    expect(screen.getByLabelText<HTMLInputElement>('Номи гурӯҳ').value).toBe('Дӯстон');
    const [first, second] = server.sent.filter(({ what }) => what === 'POST /conversations/groups');
    expect(first!.body).toEqual(second!.body);
  });
});

describe('the chat of a group', () => {
  it('[031-AC1] [031-AC11] the list shows the name of the group and who wrote last', async () => {
    server.answers['GET /conversations'] = listOf([
      { ...groupOf(), last: messageOf('a', { text: 'салом', sender: bobur }) },
      { ...groupOf({ name: 'Синф' }), id: 'c2', last: event('ADDED', { target: vera }) },
    ]);
    openSite('/messages');
    expect(await screen.findByText('Name bobur: салом')).toBeDefined();
    expect(screen.getByRole('link', { name: /Дӯстон/ }).getAttribute('href')).toBe('/messages/c1');
    expect(screen.getByText('Name bobur Name vera-ро илова кард')).toBeDefined();
  });

  it('[031-AC11] the name stands once above the messages of one person', async () => {
    await openGroup({}, [
      messageOf('d', { sender: null }), messageOf('c', { sender: vera }), messageOf('b', { sender: bobur }), messageOf('a', { sender: bobur }),
    ]);
    await screen.findByText('text d');
    const above = (name: string) => screen.getAllByText(name).filter((one) => one.tagName === 'P');
    expect(above('Name bobur')).toHaveLength(1);
    expect(above('Name vera')).toHaveLength(1);
    expect(above('Корбари нестшуда')).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Реаксия гузоштан' })).toHaveLength(4);
  });

  it('[031-AC12] shows the lines about the group, about me in other words', async () => {
    await openGroup({}, [
      event('LEFT'), event('PHOTO'), event('NAMED', { text: 'Нав' }), event('REMOVED', { isMine: true, sender: me, target: vera }),
      event('ADDED', { target: me }), event('CREATED', { text: 'Дӯстон' }),
    ]);
    for (const text of [
      'Name bobur гурӯҳи «Дӯстон»-ро сохт', 'Name bobur шуморо илова кард', 'Шумо Name vera-ро хориҷ кардед',
      'Name bobur номи гурӯҳро ба «Нав» иваз кард', 'Name bobur сурати гурӯҳро иваз кард', 'Name bobur аз гурӯҳ баромад',
    ]) expect(await screen.findByText(text)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Паёмро нест кардан' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Реаксия гузоштан' })).toBeNull();
  });

  it('[031-AC13] does not show "seen"', async () => {
    await openGroup({}, [messageOf('a', { isMine: true, sender: me })]);
    await screen.findByText('text a');
    expect(screen.queryByText('Дида шуд')).toBeNull();
  });
});

describe('the window of the group', () => {
  it('[031-AC14] shows the people, and the admin has the button "remove"', async () => {
    await openWindow();
    expect(dialog().getAllByText('Админ')).toHaveLength(1);
    expect(dialog().getAllByRole('button', { name: /^Хориҷ кардан/ })).toHaveLength(2); // not for myself
  });

  it('[031-AC14] a usual member cannot remove, but can add and change the name', async () => {
    await openWindow({ isAdmin: false });
    expect(dialog().queryByRole('button', { name: /^Хориҷ кардан/ })).toBeNull();
    expect(dialog().getByRole('button', { name: 'Илова кардани одам' })).toBeDefined();
    expect(dialog().getByLabelText('Номи гурӯҳ')).toBeDefined();
  });

  it('[031-AC5] saves a new name and removes the photo', async () => {
    await openWindow({ photoUrl: '/api/media/p' });
    server.answers['PATCH /conversations/c1/group'] = () => Response.json({ conversation: groupOf() });
    const field = dialog().getByLabelText('Номи гурӯҳ');
    const save = dialog().getByRole<HTMLButtonElement>('button', { name: 'Сабт' });
    expect(save.disabled).toBe(true); // nothing has changed
    await userEvent.clear(field);
    await userEvent.type(field, 'Синф');
    await userEvent.click(save);
    await waitFor(() => expect(last()).toEqual({ what: 'PATCH /conversations/c1/group', body: { name: 'Синф' } }));
    await press('Нест кардани сурат');
    await waitFor(() => expect(last().body).toEqual({ mediaId: null }));
  });

  it('[031-AC16] works with the keyboard only', async () => {
    await openGroup();
    screen.getByRole('button', { name: /Дӯстон/ }).focus();
    await userEvent.keyboard('{Enter}');
    server.answers['PATCH /conversations/c1/group'] = () => Response.json({ conversation: groupOf() });
    (await dialog().findByLabelText('Номи гурӯҳ')).focus();
    await userEvent.keyboard(' 2{Enter}');
    await waitFor(() => expect(last().body).toEqual({ name: 'Дӯстон 2' }));
  });

  it('[031-AC5] a file that is not a photo is refused with a reason', async () => {
    await openWindow();
    await userEvent.upload(dialog().getByLabelText('Интихоби сурат'), new File(['text'], 'a.png', { type: 'image/png' }));
    expect((await dialog().findByRole('alert')).textContent).toMatch(/Ин сурат мувофиқ нест/);
    expect(server.sent).toEqual([]);
  });

  it('[031-AC3] adds people; who is here already cannot be marked', async () => {
    server.answers['GET /users/anna/following'] = listOf([bobur, card('4', 'dima')]);
    await openWindow();
    await press('Илова кардани одам');
    await pick('dima');
    expect(screen.queryByRole('checkbox', { name: 'Интихоб: bobur' })).toBeNull();
    server.answers['POST /conversations/c1/members'] = () => refuse(409, 'GROUP_FULL');
    await press('Илова кардан (1)');
    expect((await screen.findByRole('alert')).textContent).toBe('Дар гурӯҳ то 32 нафар шуда метавонад');
    server.answers['POST /conversations/c1/members'] = noContent;
    await press('Илова кардан (1)');
    await dialog().findByText('vera'); // back to the list
    expect(last()).toEqual({ what: 'POST /conversations/c1/members', body: { userIds: ['4'] } });
  });

  it('[031-AC6] the admin removes a person after a question', async () => {
    await openWindow();
    server.answers['DELETE /conversations/c1/members/3'] = noContent;
    await press('Хориҷ кардан: vera');
    expect(dialog().getByText('vera-ро аз гурӯҳ хориҷ мекунед?')).toBeDefined();
    expect(server.sent).toEqual([]);
    await press('Ҳа, хориҷ кардан');
    await waitFor(() => expect(last().what).toBe('DELETE /conversations/c1/members/3'));
    expect(address()).toBe('/messages/c1');
  });

  it('[031-AC7] leaving asks first and goes back to the list', async () => {
    await openWindow();
    const what = `/conversations/c1/members/${anna.id}`;
    server.answers[`DELETE ${what}`] = noNetwork;
    await press('Баромадан аз гурӯҳ');
    await press('Ҳа, баромадан');
    expect((await dialog().findByRole('alert')).textContent).toMatch(/Сервер ҷавоб надод/);
    server.answers[`DELETE ${what}`] = noContent;
    await press('Ҳа, баромадан');
    await waitFor(() => expect(address()).toBe('/messages'));
  });

  it('[031-AC6] a removed person sees that the chat is not available', async () => {
    server.answers['GET /conversations/c1'] = () => refuse(404, 'NOT_FOUND');
    openSite('/messages/c1');
    expect(await screen.findByText('Ин сӯҳбат дастрас нест')).toBeDefined();
  });
});
