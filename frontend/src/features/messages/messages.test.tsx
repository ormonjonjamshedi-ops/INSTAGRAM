import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { anna, noNetwork, profileOf, refuse, startFakeServer } from '../../test/fake-server';
import { chatOf, listOf, messageOf, noContent, stubScroll } from '../../test/messages';
import { address, openSite } from '../../test/open-site';
import type { Conversation, Message } from './api';
import { fullTime, shortTime } from './time';

let server: ReturnType<typeof startFakeServer>;
let screenEdge: ReturnType<typeof stubScroll>;
beforeEach(() => {
  server = startFakeServer();
  screenEdge = stubScroll();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

const list = () => within(screen.getByRole('region', { name: 'Рӯйхати сӯҳбатҳо' }));
const chat = () => within(screen.getByRole('region', { name: 'Сӯҳбат' }));
const sent = () => server.sent.map((request) => request.what);
const button = (name: string | RegExp) => chat().queryByRole<HTMLButtonElement>('button', { name });
const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }));
const texts = () => chat().queryAllByText(/^text /).map((text) => text.textContent);

/** Opens the pages of messages and waits for them: the site first asks who I am. */
async function openMessages(path: string) {
  openSite(path);
  await screen.findByRole('region', { name: 'Сӯҳбат', hidden: true });
}

function answerChat(conversation: Conversation, messages: Message[]) {
  server.answers['GET /conversations/c1'] = () => Response.json({ conversation });
  server.answers['GET /conversations/c1/messages'] = listOf(messages);
  server.answers['PUT /conversations/c1/read'] = noContent;
}
async function openChat(changes: Partial<Conversation> = {}, messages: Message[] = []) {
  answerChat(chatOf(changes), messages);
  await openMessages('/messages/c1');
  await chat().findByText(messages[0]?.text ?? 'Ҳоло паём нест. Аввалинро нависед.');
}

/** The server keeps the message under the id that the site has made. */
function acceptMessages() {
  server.answers['POST /conversations/c1/messages'] = () => {
    const { id, text } = server.sent.at(-1)!.body as { id: string; text: string };
    const message = messageOf(id, { isMine: true, text });
    server.answers['GET /conversations/c1/messages'] = listOf([message]);
    return Response.json({ message }, { status: 201 });
  };
}
const field = () => chat().getByLabelText<HTMLTextAreaElement>('Паём нависед');

describe('the list', () => {
  const row = (id: string, name: string, changes: Partial<Conversation> = {}) => chatOf({
    id, person: { id, username: name.toLowerCase(), fullName: name, avatarUrl: null },
    last: messageOf(`last-${id}`, { text: `hello from ${name}` }), ...changes,
  });

  it('[013-AC3] shows the name, the last message, the time and what is unread', async () => {
    const today = new Date().toISOString();
    server.answers['GET /conversations'] = listOf([
      row('c2', 'Vera', { isUnread: true, last: messageOf('a', { text: 'news', createdAt: today }) }),
      row('c3', 'Karim', { last: messageOf('b', { text: 'my words', isMine: true }) }),
    ]);
    await openMessages('/messages');
    const [vera, karim] = (await list().findAllByRole('link', { name: /Vera|Karim/ })) as [HTMLElement, HTMLElement];
    expect(vera.getAttribute('href')).toBe('/messages/c2');
    expect(within(vera).getByText('news')).toBeDefined();
    expect(within(vera).getByText(`· ${shortTime(today)}`)).toBeDefined();
    expect(within(vera).getByText('Нахонда')).toBeDefined();
    expect(within(karim).getByText('Шумо: my words')).toBeDefined();
    expect(within(karim).queryByText('Нахонда')).toBeNull();
  });

  it('[013-AC3] gives ten at a time, a conversation that moved is shown once', async () => {
    server.answers['GET /conversations?box=main'] = listOf([row('c2', 'Vera'), row('c3', 'Karim')], '7');
    server.answers['GET /conversations?box=main&before=7'] = listOf([row('c3', 'Karim'), row('c4', 'Said')]);
    await openMessages('/messages');
    await userEvent.click(await list().findByRole('button', { name: 'Боз нишон деҳ' }));
    await list().findByText('Said');
    expect(list().getAllByText(/^(Vera|Karim|Said)$/).map((name) => name.textContent)).toEqual(['Vera', 'Karim', 'Said']);
    expect(list().queryByRole('button', { name: 'Боз нишон деҳ' })).toBeNull();
  });

  it('[013-AC16] the requests have their own page and number', async () => {
    server.answers['GET /conversations/counts'] = () => Response.json({ unread: 0, requests: 3 });
    server.answers['GET /conversations?box=requests'] = listOf([row('c2', 'Vera', { isRequest: true })]);
    await openMessages('/messages');
    await userEvent.click(await list().findByRole('link', { name: 'Дархостҳо (3)' }));
    expect(address()).toBe('/messages/requests');
    expect(await list().findByText('Vera')).toBeDefined();
    await userEvent.click(list().getByRole('link', { name: 'Ба қафо' }));
    expect(address()).toBe('/messages');
  });

  it('[013-AC5] the menu shows the number of unread chats', async () => {
    server.answers['GET /conversations/counts'] = () => Response.json({ unread: 2, requests: 5 });
    openSite('/reels');
    expect(await screen.findByText('Сӯҳбатҳои нахонда: 2')).toBeDefined();
  });

  it('[013-AC31] loading, an error with "again", and empty', async () => {
    server.answers['GET /conversations'] = () => new Promise(() => {});
    await openMessages('/messages');
    expect(await list().findByText('Сӯҳбатҳо бор мешаванд')).toBeDefined();
    cleanup();
    server.answers['GET /conversations'] = () => refuse(500, 'INTERNAL_ERROR');
    await openMessages('/messages');
    expect((await list().findByRole('alert')).textContent).toContain('Сӯҳбатҳо бор нашуданд');
    server.answers['GET /conversations'] = listOf([]);
    await press('Аз нав');
    expect(await list().findByText('Ҳоло сӯҳбат нест')).toBeDefined();
    cleanup();
    await openMessages('/messages/requests');
    expect(await list().findByText('Ҳоло дархост нест')).toBeDefined();
  });
});

describe('a chat', () => {
  it('[013-AC4] shows old messages on top and loads older ones when I scroll up', async () => {
    answerChat(chatOf(), []);
    server.answers['GET /conversations/c1/messages'] = listOf([messageOf('4'), messageOf('3')], '3');
    server.answers['GET /conversations/c1/messages?before=3'] = listOf([messageOf('3'), messageOf('2'), messageOf('1')]);
    await openMessages('/messages/c1');
    await chat().findByText('text 4');
    expect(texts()).toEqual(['text 3', 'text 4']);
    act(() => screenEdge.scrollUp());
    await chat().findByText('text 1');
    expect(texts()).toEqual(['text 1', 'text 2', 'text 3', 'text 4']);
  });

  it('[013-AC4] older messages did not load: the rest stays, "again" helps', async () => {
    answerChat(chatOf(), []);
    server.answers['GET /conversations/c1/messages'] = listOf([messageOf('2')], '2');
    server.answers['GET /conversations/c1/messages?before=2'] = noNetwork;
    await openMessages('/messages/c1');
    await chat().findByText('text 2');
    act(() => screenEdge.scrollUp());
    await chat().findByRole('alert');
    expect(texts()).toEqual(['text 2']);
    server.answers['GET /conversations/c1/messages?before=2'] = listOf([messageOf('1')]);
    await press('Аз нав');
    expect(await chat().findByText('text 1')).toBeDefined();
  });

  it('[013-AC4] older messages do not move me to the end, even if one of them is mine', async () => {
    answerChat(chatOf(), []);
    server.answers['GET /conversations/c1/messages'] = listOf([messageOf('2')], '2');
    server.answers['GET /conversations/c1/messages?before=2'] = listOf([messageOf('1', { isMine: true })]);
    await openMessages('/messages/c1');
    await chat().findByText('text 2');
    const frame = chat().getByRole('list').parentElement!.parentElement!;
    frame.scrollTop = -300;
    act(() => screenEdge.scrollUp());
    await chat().findByText('text 1');
    expect(frame.scrollTop).toBe(-300);
  });

  it('[013-AC34] [026-AC1] mine is purple and blue on the right, the other one is grey on the left', async () => {
    await openChat({}, [messageOf('2', { isMine: true }), messageOf('1')]);
    const [other, mine] = ['text 1', 'text 2'].map((text) => chat().getByText(text)) as [HTMLElement, HTMLElement];
    const rowOf = (text: HTMLElement) => text.closest<HTMLElement>('.group')!;
    expect(mine.className).toContain('bg-my-message');
    expect(rowOf(mine).className).toContain('flex-row-reverse');
    expect(other.className).toContain('bg-surface');
    expect(rowOf(other).className).not.toContain('flex-row-reverse');
    expect(within(rowOf(mine)).getByText('Шумо')).toBeDefined(); // for a screen reader
    expect(within(rowOf(other)).getByText('Bobur Aliev')).toBeDefined();
  });

  it('[013-AC31] loading, an error with "again", no messages, a missing chat', async () => {
    answerChat(chatOf(), []);
    server.answers['GET /conversations/c1'] = noNetwork;
    await openMessages('/messages/c1');
    expect((await chat().findByRole('alert')).textContent).toContain('Паёмҳо бор нашуданд');
    answerChat(chatOf(), []);
    await press('Аз нав');
    expect(await chat().findByText('Ҳоло паём нест. Аввалинро нависед.')).toBeDefined();
    cleanup();
    await openMessages('/messages/other');
    expect(await chat().findByText('Ин сӯҳбат дастрас нест')).toBeDefined();
  });

  it('[013-AC28] a deleted account has a name and no link, no photo and no field', async () => {
    await openChat({ person: null, writing: 'GONE' }, [messageOf('1')]);
    expect(chat().getAllByText('Корбари нестшуда').length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: /Корбари нестшуда/ })).toBeNull();
    expect(chat().queryByLabelText('Паём нависед')).toBeNull();
    expect(chat().getByText('Ин аккаунт нест шудааст, навиштан мумкин нест.')).toBeDefined();
  });

  it('the time: today only the clock, another day with the date', () => {
    const now = new Date(2026, 11, 25, 12, 0);
    expect(shortTime(new Date(2026, 11, 25, 9, 5).toISOString(), now)).toBe('09:05');
    expect(shortTime(new Date(2026, 11, 24, 9, 5).toISOString(), now)).toBe('24.12.2026');
    expect(fullTime(new Date(2026, 11, 24, 9, 5).toISOString(), now)).toBe('24.12.2026, 09:05');
  });
});

describe('opening a chat', () => {
  it('[013-AC1] from the profile of a person', async () => {
    const bobur = { ...anna, id: '2', username: 'bobur', fullName: 'Bobur Aliev' };
    server.answers['GET /users/bobur'] = () => Response.json({ profile: profileOf(bobur, { isMe: false }) });
    server.answers['POST /conversations'] = () => Response.json({ conversation: chatOf() });
    answerChat(chatOf(), [messageOf('1')]);
    openSite('/u/bobur');
    await press('Паём навиштан');
    expect(server.sent).toEqual([{ what: 'POST /conversations', body: { userId: '2' } }]);
    expect(await chat().findByText('text 1')).toBeDefined();
    expect(address()).toBe('/messages/c1');
    cleanup();
    openSite('/u/anna');
    await screen.findByRole('link', { name: 'Таҳрири профил' });
    expect(screen.queryByRole('button', { name: 'Паём навиштан' })).toBeNull(); // not to myself
  });

  it('[013-AC1] from the page of messages, after finding a person', async () => {
    const people = [{ id: '1', username: 'anna', fullName: 'Me', avatarUrl: null }, { id: '2', username: 'bobur', fullName: 'Bobur Aliev', avatarUrl: null }];
    server.answers['GET /search/people?q=b&limit=10'] = listOf(people);
    server.answers['POST /conversations'] = noNetwork;
    answerChat(chatOf(), []);
    await openMessages('/messages');
    await press('Паём навиштан');
    const dialog = within(screen.getByRole('dialog', { name: 'Паёми нав' }));
    expect(await dialog.findByText('Ном ё username-ро нависед')).toBeDefined();
    await userEvent.type(dialog.getByLabelText('Ҷустуҷӯи одам'), 'b');
    await dialog.findByText('bobur');
    expect(dialog.queryByRole('button', { name: 'Навиштан: anna' })).toBeNull();
    await press('Навиштан: bobur');
    expect((await dialog.findByRole('alert')).textContent).toBe('Сӯҳбат кушода нашуд. Аз нав кӯшиш кунед.');
    server.answers['POST /conversations'] = () => Response.json({ conversation: chatOf() });
    await press('Навиштан: bobur');
    await waitFor(() => expect(address()).toBe('/messages/c1'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('writing', () => {
  it('[013-AC6] Enter sends, Shift+Enter makes a new line, the field becomes empty', async () => {
    acceptMessages();
    await openChat();
    await userEvent.type(field(), '  one{Shift>}{Enter}{/Shift}two  {Enter}');
    expect(field().value).toBe('');
    expect(await chat().findByText(/one\s+two/)).toBeDefined();
    expect(server.sent[0]).toEqual({ what: 'POST /conversations/c1/messages', body: { id: expect.any(String), text: 'one\ntwo' } });
    await userEvent.type(field(), 'text button');
    await press('Фиристодан');
    await waitFor(() => expect(sent().filter((what) => what.endsWith('/messages'))).toHaveLength(2));
  });

  it('[013-AC6] my new message is on the screen, even if I was reading the old ones', async () => {
    acceptMessages();
    await openChat({}, [messageOf('1')]);
    const frame = chat().getByRole('list').parentElement!.parentElement!;
    frame.scrollTop = -300;
    await userEvent.type(field(), 'text new{Enter}');
    expect(frame.scrollTop).toBe(0);
  });

  it('[013-AC7] an empty or too long text is not sent', async () => {
    await openChat();
    expect(button('Фиристодан')).toBeNull();
    await userEvent.type(field(), '   {Enter}');
    fireEvent.change(field(), { target: { value: 'x'.repeat(1001) } });
    expect(button('Фиристодан')!.disabled).toBe(true);
    expect(chat().getByRole('alert').textContent).toBe('Матн хеле дароз аст: 1001 аз 1000');
    await userEvent.type(field(), '{Enter}');
    expect(sent()).toEqual([]);
    fireEvent.change(field(), { target: { value: 'x'.repeat(1000) } });
    expect(button('Фиристодан')!.disabled).toBe(false);
  });

  it('[013-AC8] a failed message stays with "again", which sends the same id', async () => {
    server.answers['POST /conversations/c1/messages'] = noNetwork;
    await openChat();
    await userEvent.type(field(), 'text lost{Enter}');
    expect((await chat().findByRole('alert')).textContent).toContain('Сервер ҷавоб надод');
    expect(texts()).toEqual(['text lost']);

    // It is still here after I open another page.
    await userEvent.click(screen.getByRole('link', { name: 'Reels' }));
    act(() => window.history.back());
    act(() => { window.history.replaceState(null, '', '/messages/c1'); window.dispatchEvent(new PopStateEvent('popstate')); });
    expect(await chat().findByText('text lost')).toBeDefined();

    acceptMessages();
    await press('Аз нав');
    await waitFor(() => expect(chat().queryByRole('alert')).toBeNull());
    const ids = server.sent.filter(({ what }) => what.endsWith('/messages')).map(({ body }) => (body as { id: string }).id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(1);
    expect(texts()).toEqual(['text lost']);
  });

  it('[013-AC8] the message has come, only its answer was lost: it is shown once', async () => {
    server.answers['POST /conversations/c1/messages'] = () => {
      const { id, text } = server.sent.at(-1)!.body as { id: string; text: string };
      server.answers['GET /conversations/c1/messages'] = listOf([messageOf(id, { isMine: true, text })]);
      return noNetwork();
    };
    await openChat();
    await userEvent.type(field(), 'text once{Enter}');
    await waitFor(() => expect(button('Паёмро нест кардан')).not.toBeNull()); // now it is a message of the server
    expect(texts()).toEqual(['text once']);
    expect(chat().queryByRole('alert')).toBeNull();
  });

  it('[013-AC26] a deleted message does not come back as a failed one', async () => {
    server.answers['POST /conversations/c1/messages'] = () => {
      const { id, text } = server.sent.at(-1)!.body as { id: string; text: string };
      server.answers['GET /conversations/c1/messages'] = listOf([messageOf(id, { isMine: true, text })]);
      server.answers[`DELETE /messages/${id}`] = () => {
        server.answers['GET /conversations/c1/messages'] = listOf([]);
        return noContent();
      };
      return noNetwork(); // the message is on the server, only the answer was lost
    };
    await openChat();
    await userEvent.type(field(), 'text once{Enter}');
    await press('Паёмро нест кардан');
    await press('Ҳа, нест кардан');
    expect(await chat().findByText('Ҳоло паём нест. Аввалинро нависед.')).toBeDefined();
    expect(texts()).toEqual([]);
  });

  it('[013-AC8] a failed message can be removed', async () => {
    server.answers['POST /conversations/c1/messages'] = () => refuse(500, 'INTERNAL_ERROR');
    await openChat();
    await userEvent.type(field(), 'text bad{Enter}');
    await press('Гирифтан');
    expect(texts()).toEqual([]);
  });

  it('[013-AC19] a private account: the field is closed until my first message is accepted', async () => {
    server.answers['POST /conversations/c1/messages'] = () => {
      answerChat(chatOf({ writing: 'WAIT' }), []);
      return refuse(403, 'WAIT_FOR_ACCEPT');
    };
    await openChat();
    await userEvent.type(field(), 'text second{Enter}');
    expect(await chat().findByText(/^Аккаунти bobur пӯшида аст/)).toBeDefined();
    expect(chat().queryByLabelText('Паём нависед')).toBeNull();
    expect(chat().getByRole('alert').textContent).toContain('Аввал бояд паёми пештараатон қабул шавад');
  });
});

describe('a request to me', () => {
  it('[013-AC17] accept opens a usual chat', async () => {
    server.answers['POST /conversations/c1/accept'] = () => {
      answerChat(chatOf(), [messageOf('1')]);
      return noContent();
    };
    await openChat({ isRequest: true }, [messageOf('1')]);
    expect(chat().getByText('bobur ба шумо паём навиштан мехоҳад. Қабул мекунед?')).toBeDefined();
    expect(field()).toBeDefined(); // an answer accepts it too
    await press('Қабул');
    await waitFor(() => expect(button('Қабул')).toBeNull());
    expect(address()).toBe('/messages/c1');
  });

  it('[013-AC20] decline leads back to the requests, an error stays on the screen', async () => {
    server.answers['POST /conversations/c1/decline'] = noNetwork;
    await openChat({ isRequest: true }, [messageOf('1')]);
    await press('Рад кардан');
    expect((await chat().findByRole('alert')).textContent).toBe('Нашуд. Аз нав кӯшиш кунед.');
    server.answers['POST /conversations/c1/decline'] = noContent;
    await press('Рад кардан');
    await waitFor(() => expect(address()).toBe('/messages/requests'));
  });
});

describe('deleting', () => {
  it('[013-AC26] asks first, then the message goes away', async () => {
    server.answers['DELETE /messages/1'] = () => {
      server.answers['GET /conversations/c1/messages'] = listOf([]);
      return noContent();
    };
    await openChat({}, [messageOf('1', { isMine: true })]);
    await press('Паёмро нест кардан');
    await press('Бекор кардан');
    expect(sent()).toEqual([]);
    await press('Паёмро нест кардан');
    await press('Ҳа, нест кардан');
    await waitFor(() => expect(texts()).toEqual([]));
    expect(sent()).toEqual(['DELETE /messages/1']);
  });

  it('[013-AC27] the message of another person has no such button, nobody can edit', async () => {
    await openChat({}, [messageOf('1')]);
    expect(button('Паёмро нест кардан')).toBeNull();
    expect(button(/Таҳрир/)).toBeNull();
  });
});

describe('reading', () => {
  it('[013-AC25] an open chat on the screen is read up to the newest message of the other person', async () => {
    await openChat({ isUnread: true }, [messageOf('3', { isMine: true, number: 30 }), messageOf('2', { number: 20 }), messageOf('1', { number: 10 })]);
    await waitFor(() => expect(server.sent).toEqual([{ what: 'PUT /conversations/c1/read', body: { number: 20 } }]));
  });

  it('[013-AC25] nothing is read while I look at another tab', async () => {
    const visible = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await openChat({ isUnread: true }, [messageOf('1', { number: 10 })]);
    expect(sent()).toEqual([]);
    visible.mockReturnValue('visible');
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(sent()).toEqual(['PUT /conversations/c1/read']));
  });

  it('[013-AC25] "seen" stands under the last message that was read', async () => {
    await openChat({ seenId: '1' }, [messageOf('2', { isMine: true }), messageOf('1', { isMine: true })]);
    const seen = chat().getAllByText('Дида шуд');
    expect(seen).toHaveLength(1);
    expect(seen[0]!.closest('li')!.textContent).toContain('text 1');
  });
});

it('[013-AC32] a phone shows only the list or only the chat', async () => {
  const isOnPhone = (name: string) => !screen.getByRole('region', { name, hidden: true }).className.split(' ').includes('hidden');
  await openMessages('/messages');
  expect([isOnPhone('Рӯйхати сӯҳбатҳо'), isOnPhone('Сӯҳбат')]).toEqual([true, false]);
  cleanup();
  await openChat();
  expect([isOnPhone('Рӯйхати сӯҳбатҳо'), isOnPhone('Сӯҳбат')]).toEqual([false, true]);
});

const foreign = { ru: /[ӣӯҳҷқғ]/i, en: /[а-яёӣӯҳҷқғ]/i };

it.each([
  ['ru', 'Напишите сообщение'],
  ['en', 'Write a message'],
] as const)('[013-AC33] a chat and the names of its buttons in %s', async (language, place) => {
  localStorage.setItem('lahza.lang', language);
  const person = { id: '2', username: 'bobur', fullName: 'Bobur Aliev', avatarUrl: null };
  answerChat(chatOf({ person, isRequest: true }), [messageOf('1', { isMine: true }), messageOf('2', { kind: 'POST', text: null })]);
  openSite('/messages/c1');
  expect(await screen.findByLabelText(place)).toBeDefined();
  await screen.findByText('text 1');
  const main = screen.getByRole('main');
  const names = [...main.querySelectorAll('[aria-label], [title]')].map((one) => `${one.getAttribute('aria-label')} ${one.getAttribute('title')}`);
  expect(`${main.textContent} ${names.join(' ')}`).not.toMatch(foreign[language]);
});

it.each([
  ['ru', 'Ваши сообщения', 'Пока нет чатов'],
  ['en', 'Your messages', 'No chats yet'],
])('[013-AC33] messages in %s', async (language, yours, empty) => {
  localStorage.setItem('lahza.lang', language);
  openSite('/messages');
  expect(await screen.findByText(empty)).toBeDefined();
  expect(screen.getByText(yours)).toBeDefined();
  expect(screen.getByRole('main').textContent).not.toMatch(/[ӣӯҳҷқғ]/i);
});
