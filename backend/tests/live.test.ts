// The live connection: who may open it, who is told about a change and when it is closed.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { startLive } from '../src/modules/live/live.server.js';
import { app, db, newUser, ORIGIN, PASSWORD, type TestUser } from './support/people.js';
import { follow, open, write } from './support/talk.js';

let server: Server;
beforeAll(async () => {
  server = createServer(app);
  startLive(server, db, ORIGIN);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
});
afterAll(() => server.close());

let anna: TestUser;
let bobur: TestUser;
let vera: TestUser;
beforeEach(async () => {
  await db.conversation.deleteMany();
  await db.user.deleteMany();
  [anna, bobur, vera] = [await newUser('anna'), await newUser('bobur'), await newUser('vera')];
});

const sockets: WebSocket[] = [];
afterEach(() => {
  vi.useRealTimers();
  sockets.splice(0).forEach((socket) => socket.terminate());
});

/** Opens a socket and sends its first message, like the site does. */
function connect(firstMessage: string, origin = ORIGIN, path = '/api/live') {
  const socket = new WebSocket(`ws://127.0.0.1:${(server.address() as AddressInfo).port}${path}`, { origin });
  sockets.push(socket);
  const line = { got: [] as { type: string; conversationId?: string }[], isClosed: false };
  socket.on('open', () => socket.send(firstMessage));
  socket.on('message', (data) => line.got.push(JSON.parse(String(data))));
  socket.on('error', () => {}); // a refused socket is closed too
  socket.on('close', () => { line.isClosed = true; });
  return line;
}

const ticketOf = async (user: TestUser) => (await user.post('/api/live/ticket').expect(200)).body.ticket as string;

/** A connection that is ready. `changed` are the conversations it was told about. */
async function listen(user: TestUser) {
  const line = connect(await ticketOf(user));
  await vi.waitFor(() => expect(line.got).toEqual([{ type: 'ready' }]));
  return { isClosed: () => line.isClosed, got: () => line.got.slice(1), changed: () => line.got.slice(1).map((message) => message.conversationId) };
}

const isClosed = (line: { isClosed: boolean }) => vi.waitFor(() => expect(line.isClosed).toBe(true));

/** Another session of the same person, for example on a phone. */
async function secondSession(user: TestUser): Promise<TestUser> {
  const { headers } = await user.post('/api/auth/login', { email: user.email, password: PASSWORD }).expect(200);
  const cookie = String(headers['set-cookie']?.[0]).split(';')[0]!;
  const post = (path: string, body?: object) => user.post(path, body).set('Cookie', cookie);
  return { ...user, cookie, post };
}

it('[013-AC24] a guest gets no ticket and a stranger site gets no connection', async () => {
  await anna.post('/api/live/ticket').set('Cookie', '').expect(401);
  await anna.post('/api/live/ticket').set('Origin', 'https://evil.example').expect(403);
  const line = connect(await ticketOf(anna), 'https://evil.example');
  await isClosed(line);
  expect(line.got).toEqual([]);
  await isClosed(connect('', ORIGIN, '/api/other'));
});

it('[013-AC24] a ticket works once and a made-up one never', async () => {
  const ticket = await ticketOf(anna);
  const first = connect(ticket);
  await vi.waitFor(() => expect(first.got).toEqual([{ type: 'ready' }]));
  for (const wrong of [ticket, 'made-up', '']) {
    const line = connect(wrong);
    await isClosed(line);
    expect(line.got).toEqual([]);
  }
  expect(first.isClosed).toBe(false);
});

it('[013-AC24] a ticket lives 60 seconds', async () => {
  const [young, old] = [await ticketOf(anna), await ticketOf(anna)];
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 58_000 });
  const line = connect(young);
  await vi.waitFor(() => expect(line.got).toEqual([{ type: 'ready' }]));
  vi.setSystemTime(Date.now() + 3_000);
  await isClosed(connect(old));
});

it('[013-AC24] a ticket dies together with its session', async () => {
  const ticket = await ticketOf(anna);
  await anna.post('/api/auth/logout').expect(204);
  const line = connect(ticket);
  await isClosed(line);
  expect(line.got).toEqual([]);
});

it('[013-AC22] both people are told about a new, a deleted and a read message, a stranger is not', async () => {
  await follow(bobur, anna);
  const talk = await open(anna, bobur);
  const [a, b, v] = [await listen(anna), await listen(bobur), await listen(vera)];

  const message = await write(anna, talk, 'secret text');
  await vi.waitFor(() => expect([a.changed(), b.changed()]).toEqual([[talk], [talk]]));
  await bobur.put(`/api/conversations/${talk}/read`, { number: message.number }).expect(204);
  await vi.waitFor(() => expect([a.changed().length, b.changed().length]).toEqual([2, 2]));
  await bobur.put(`/api/conversations/${talk}/read`, { number: message.number }).expect(204); // nothing new
  await anna.delete(`/api/messages/${message.id}`).expect(204);
  await vi.waitFor(() => expect([a.changed().length, b.changed().length]).toEqual([3, 3]));
  expect(v.changed()).toEqual([]);
});

it('[029-AC10] both people are told about a reaction and about its end, a stranger is not', async () => {
  await follow(anna, bobur);
  await follow(bobur, anna);
  const talk = await open(anna, bobur);
  const { id } = await write(anna, talk);
  const [a, b, v] = [await listen(anna), await listen(bobur), await listen(vera)];
  await bobur.put(`/api/messages/${id}/reaction`, { emoji: '❤️' }).expect(204);
  await vi.waitFor(() => expect([a.changed(), b.changed()]).toEqual([[talk], [talk]]));
  await bobur.delete(`/api/messages/${id}/reaction`).expect(204);
  await vi.waitFor(() => expect([a.changed(), b.changed()]).toEqual([[talk, talk], [talk, talk]]));
  expect(v.changed()).toEqual([]);
});

it('[013-AC24] the signal has no text, only the conversation', async () => {
  const talk = await open(anna, bobur);
  const line = connect(await ticketOf(bobur));
  await vi.waitFor(() => expect(line.got).toHaveLength(1));
  await write(anna, talk, 'secret text');
  await vi.waitFor(() => expect(line.got).toEqual([{ type: 'ready' }, { type: 'changed', conversationId: talk }]));
});

it('[013-AC22] a request: the reader is told about messages, the sender is not told about reading', async () => {
  const talk = await open(anna, bobur);
  const [a, b] = [await listen(anna), await listen(bobur)];
  const { number } = await write(anna, talk);
  await vi.waitFor(() => expect(b.changed()).toEqual([talk]));
  await bobur.put(`/api/conversations/${talk}/read`, { number }).expect(204);
  await vi.waitFor(() => expect(b.changed()).toHaveLength(2)); // his other windows
  expect(a.changed()).toEqual([talk]);
  await bobur.post(`/api/conversations/${talk}/accept`).expect(204);
  await vi.waitFor(() => expect([a.changed().length, b.changed().length]).toEqual([2, 3]));
});

it('[013-AC22] after "decline" the sender hears nothing about it and the owner hears nothing more', async () => {
  const [talk, other] = [await open(anna, bobur), await open(vera, bobur)];
  const old = await write(anna, talk);
  const [a, b] = [await listen(anna), await listen(bobur)];
  await bobur.post(`/api/conversations/${talk}/decline`).expect(204);
  await vi.waitFor(() => expect(b.changed()).toEqual([talk])); // only his own windows
  await write(anna, talk);
  await anna.delete(`/api/messages/${old.id}`).expect(204);
  await write(vera, other); // the signals keep their order: if this one is here, the others were not sent
  await vi.waitFor(() => expect(b.changed()).toEqual([talk, other]));
  expect(a.changed()).toEqual([talk, talk]); // her message and her deleting
});

it('[013-AC22] what came while it was declined stays silent after the owner changes his mind', async () => {
  const [talk, other] = [await open(anna, bobur), await open(vera, bobur)];
  await write(anna, talk);
  await bobur.post(`/api/conversations/${talk}/decline`).expect(204);
  const hidden = await write(anna, talk);
  await follow(bobur, anna);
  const b = await listen(bobur);
  await anna.delete(`/api/messages/${hidden.id}`).expect(204);
  await write(vera, other);
  await vi.waitFor(() => expect(b.changed()).toEqual([other]));
  await write(anna, talk);
  await vi.waitFor(() => expect(b.changed()).toEqual([other, talk]));
});

it('[013-AC22] following the sender opens his request in all my windows', async () => {
  const talk = await open(anna, bobur);
  await write(anna, talk);
  const [a, b] = [await listen(anna), await listen(bobur)];
  await follow(bobur, anna);
  await vi.waitFor(() => expect([a.changed(), b.changed()]).toEqual([[talk], [talk]]));
});

it('[013-AC37] logout closes only the connections of this session', async () => {
  const phone = await secondSession(anna);
  const [here, there] = [await listen(anna), await listen(phone)];
  await anna.post('/api/auth/logout').expect(204);
  await vi.waitFor(() => expect(here.isClosed()).toBe(true), { timeout: 2000 });
  expect(there.isClosed()).toBe(false);
});

it('[013-AC37] a new password closes the other sessions, a deleted account closes all', async () => {
  const phone = await secondSession(anna);
  const [here, there, b] = [await listen(anna), await listen(phone), await listen(bobur)];
  await anna.post('/api/auth/password', { currentPassword: PASSWORD, newPassword: 'second-password' }).expect(204);
  await vi.waitFor(() => expect(there.isClosed()).toBe(true), { timeout: 2000 });
  expect(here.isClosed()).toBe(false);
  await anna.delete('/api/me', { password: 'second-password' }).expect(204);
  await vi.waitFor(() => expect(here.isClosed()).toBe(true), { timeout: 2000 });
  expect(b.isClosed()).toBe(false);
});

it('[031-AC11] [031-AC6] everybody in a group is told, also the removed person, and later not', async () => {
  const lines = [await listen(anna), await listen(bobur), await listen(vera)];
  const id = randomUUID();
  await anna.post('/api/conversations/groups', { id, name: 'Дӯстон', userIds: [bobur.id, vera.id] }).expect(201);
  const heard = (...times: number[]) => vi.waitFor(() => expect(lines.map((line) => line.changed().length)).toEqual(times));
  await heard(1, 1, 1);
  await write(bobur, id);
  await heard(2, 2, 2);
  await anna.delete(`/api/conversations/${id}/members/${vera.id}`).expect(204);
  await heard(3, 3, 3);
  await write(anna, id);
  await heard(4, 4, 3);
});

describe('writing', () => {
  const type = (user: TestUser, talk: string) => user.post(`/api/conversations/${talk}/typing`);
  const block = (user: TestUser, other: TestUser) => user.put(`/api/users/${other.id}/block`).expect(204);
  /** The signal goes at once, so after a usual message it is already here. */
  const signals = (line: { got: () => object[] }) => line.got().filter((message) => (message as { type: string }).type === 'typing');

  it('[033-AC1] the other person learns that I am writing, my own windows do not', async () => {
    await follow(bobur, anna);
    const talk = await open(anna, bobur);
    await write(anna, talk);
    const [a, b, v] = [await listen(anna), await listen(bobur), await listen(vera)];
    await type(anna, talk).expect(204);
    // Only the ids: no name and no text.
    await vi.waitFor(() => expect(b.got()).toEqual([{ type: 'typing', conversationId: talk, userId: anna.id }]));
    expect([a.got(), v.got()]).toEqual([[], []]);
  });

  it('[033-AC2] nobody is told while it is a request, on both sides', async () => {
    const talk = await open(anna, bobur);
    await write(anna, talk);
    const [a, b] = [await listen(anna), await listen(bobur)];
    await type(anna, talk).expect(204);
    await type(bobur, talk).expect(204);
    await write(anna, talk);
    await vi.waitFor(() => expect(b.changed()).toHaveLength(1));
    expect([signals(a), signals(b)]).toEqual([[], []]);
  });

  it('[033-AC1] [033-AC2] in a group everybody is told, only not a person with a block', async () => {
    const { body } = await anna.post('/api/conversations/groups', { id: randomUUID(), name: 'Three', userIds: [bobur.id, vera.id] }).expect(201);
    const group = body.conversation.id as string;
    await block(vera, anna);
    const [b, v] = [await listen(bobur), await listen(vera)];
    await type(anna, group).expect(204);
    await vi.waitFor(() => expect(signals(b)).toHaveLength(1));
    expect(signals(v)).toEqual([]);
  });

  it('[033-AC2] a stranger and a blocked person get 404', async () => {
    await follow(bobur, anna);
    const talk = await open(anna, bobur);
    await write(anna, talk);
    const b = await listen(bobur);
    await type(vera, talk).expect(404);
    await type(anna, 'missing').expect(404);
    await block(bobur, anna);
    await type(anna, talk).expect(404);
    expect(signals(b)).toEqual([]);
  });
});
