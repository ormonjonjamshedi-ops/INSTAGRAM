// Calls: who may call, who hears it, ten places, the end and the lines in the chat. LiveKit is a fake here.
import { createHash, randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { TokenVerifier } from 'livekit-server-sdk';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/core/config.js';
import { createCallRooms, type CallRooms } from '../src/modules/calls/call-rooms.js';
import { createCalls, type Calls } from '../src/modules/calls/calls.service.js';
import { startLive } from '../src/modules/live/live.server.js';
import { db, newUser, ORIGIN, PASSWORD, type TestUser } from './support/people.js';
import { counts, messages, open, see, write } from './support/talk.js';

/** LiveKit without the internet: the names of the people in every room. */
let inside: Map<string, string[]>;
let removed: string[];
let isBroken: boolean;
const rooms: CallRooms = {
  url: 'wss://fake', prefix: 'call-test-',
  open: async (room) => {
    if (isBroken) throw new Error('secret-value');
    inside.set(room, []);
  },
  close: async (room) => void inside.delete(room),
  people: async (room) => inside.get(room) ?? [],
  remove: async (_room, identity) => void removed.push(identity),
  tokenFor: async (room, identity) => `${room} ${identity}`,
  clean: async () => {},
};

let calls: Calls;
let app: ReturnType<typeof createApp>;
let server: Server;
beforeAll(async () => {
  server = createServer((req, res) => app(req, res));
  startLive(server, db, ORIGIN);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
});
afterAll(() => server.close());

let anna: TestUser;
let bobur: TestUser;
let vera: TestUser;
beforeEach(async () => {
  [inside, removed, isBroken] = [new Map(), [], false];
  calls = createCalls(db, rooms);
  app = createApp(db, ORIGIN, undefined, calls);
  await db.conversation.deleteMany();
  await db.user.deleteMany();
  [anna, bobur, vera] = [await newUser('anna'), await newUser('bobur'), await newUser('vera')];
});
afterEach(() => vi.useRealTimers());

type Method = 'get' | 'post' | 'delete';
const ask = (user: { cookie: string }, method: Method, path: string, body?: object) => {
  const call = request(app)[method](`/api${path}`).set('Origin', ORIGIN).set('Cookie', user.cookie);
  return body ? call.send(body) : call;
};
const start = (user: TestUser, talk: string, kind = 'VOICE') => ask(user, 'post', `/conversations/${talk}/call`, { kind });
const join = (user: { cookie: string }, id: string) => ask(user, 'post', `/calls/${id}/join`);
const leave = (user: TestUser, id: string) => ask(user, 'delete', `/calls/${id}/me`);
const list = async (user: TestUser) => (await ask(user, 'get', '/calls').expect(200)).body.items;
const later = (seconds: number) => vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + seconds * 1000 });
const last = async (user: TestUser, talk: string) => (await messages(user, talk)).items[0];

/** Two people who may call each other. */
async function pair(one = anna, two = bobur): Promise<string> {
  const talk = await open(one, two);
  await write(one, talk);
  await write(two, talk);
  return talk;
}
async function group(owner: TestUser, ...people: { id: string }[]): Promise<string> {
  const id = randomUUID();
  await owner.post('/api/conversations/groups', { id, name: 'Дӯстон', userIds: people.map((person) => person.id) }).expect(201);
  return id;
}
/** The person has really connected to LiveKit. */
const connect = ({ body }: { body: { token: string } }) => {
  const [room, identity] = body.token.split(' ') as [string, string];
  inside.get(room)!.push(identity);
  return { room, identity };
};
/** More people with sessions, made directly in the database: registrations are slow. */
async function crowd(size: number) {
  const people = Array.from({ length: size }, (_, i) => ({ id: randomUUID(), username: `crowd${i}`, fullName: `Crowd ${i}`, email: `c${i}@example.com`, phone: `+99291${1000000 + i}`, passwordHash: 'x' }));
  await db.user.createMany({ data: people });
  await db.session.createMany({ data: people.map(({ id }) => ({ userId: id, tokenHash: createHash('sha256').update(id).digest('hex'), expiresAt: new Date(Date.now() + 60_000_000) })) });
  return people.map(({ id }) => ({ id, cookie: `session=${id}` }));
}

describe('beginning', () => {
  it('[032-AC1] [032-AC4] the other person sees who is calling, and enters', async () => {
    const talk = await pair();
    const { body } = await start(anna, talk, 'VIDEO').expect(201);
    expect(body).toMatchObject({ url: 'wss://fake', call: { kind: 'VIDEO', title: 'Name bobur', isIn: true, isRinging: false, isAnswered: false } });
    const [seen] = await list(bobur);
    expect(seen).toMatchObject({ id: body.call.id, conversationId: talk, kind: 'VIDEO', title: 'Name anna', isGroup: false, isRinging: true, isIn: false });

    const answer = await join(bobur, seen.id).expect(200);
    expect(answer.body.call.people.map((person: { username: string }) => person.username)).toEqual(['anna', 'bobur']);
    expect(answer.body.token).not.toBe(body.token);
    expect(await list(vera)).toEqual([]);
  });

  it('[032-AC3] only after both have accepted the talk', async () => {
    const talk = await open(anna, bobur);
    await write(anna, talk);
    expect((await see(anna, talk)).canCall).toBe(false);
    expect((await see(bobur, talk)).canCall).toBe(false);
    expect((await start(anna, talk).expect(403)).body.error.code).toBe('NOT_ACCEPTED');
    await start(bobur, talk).expect(403);
    await bobur.post(`/api/conversations/${talk}/accept`).expect(204);
    expect((await see(anna, talk)).canCall).toBe(true);
    await start(anna, talk).expect(201);
  });

  it('[032-AC3] a stranger gets 404, a deleted account cannot be called', async () => {
    const talk = await pair();
    const { id } = (await start(anna, talk).expect(201)).body.call;
    await start(vera, talk).expect(404);
    await join(vera, id).expect(404);
    await ask(vera, 'post', `/calls/${id}/decline`).expect(404);
    await leave(vera, id).expect(204); // nothing happens
    expect(await list(anna)).toHaveLength(1);
    await leave(anna, id).expect(204);
    await bobur.delete('/api/me', { password: PASSWORD }).expect(204);
    await start(anna, talk).expect(403);
    await ask({ cookie: '' }, 'get', '/calls').expect(401);
    await start(anna, talk, 'FAX').expect(400);
  });

  it('[032-AC1] both press at the same moment: there is one call', async () => {
    const talk = await pair();
    const answers = await Promise.all([start(anna, talk), start(bobur, talk)]);
    expect(answers.map((res) => res.status)).toEqual([201, 201]);
    expect(answers[0].body.call.id).toBe(answers[1].body.call.id);
    expect(inside.size).toBe(1);
  });

  it('[032-AC4] everybody hears the live signal without a private word', async () => {
    const talk = await pair();
    const { ticket } = (await ask(bobur, 'post', '/live/ticket').expect(200)).body;
    const socket = new WebSocket(`ws://127.0.0.1:${(server.address() as AddressInfo).port}/api/live`, { origin: ORIGIN });
    const got: object[] = [];
    socket.on('open', () => socket.send(ticket));
    socket.on('message', (data) => got.push(JSON.parse(String(data))));
    await vi.waitFor(() => expect(got).toEqual([{ type: 'ready' }]));
    const { id } = (await start(anna, talk).expect(201)).body.call;
    await vi.waitFor(() => expect(got.at(-1)).toEqual({ type: 'call', conversationId: talk }));
    await leave(anna, id).expect(204);
    await vi.waitFor(() => expect(got.slice(2)).toEqual([{ type: 'call', conversationId: talk }, { type: 'changed', conversationId: talk }]));
    socket.terminate();
  });
});

describe('answering', () => {
  it('[032-AC5] two people: "decline" ends the call', async () => {
    const talk = await pair();
    const { id } = (await start(anna, talk).expect(201)).body.call;
    await ask(bobur, 'post', `/calls/${id}/decline`).expect(204);
    expect(await list(anna)).toEqual([]);
    expect(await last(bobur, talk)).toMatchObject({ kind: 'EVENT', event: 'MISSED', durationSec: null, sender: { username: 'anna' } });
    await join(bobur, id).expect(404);
  });

  it('[032-AC5] [032-AC6] a group: "decline" is only for me, and I may enter later', async () => {
    const talk = await group(anna, bobur, vera);
    const { id } = (await start(anna, talk).expect(201)).body.call;
    await ask(bobur, 'post', `/calls/${id}/decline`).expect(204);
    expect((await list(bobur))[0]).toMatchObject({ isRinging: false, title: 'Дӯстон' });
    expect((await list(vera))[0].isRinging).toBe(true);
    await join(vera, id).expect(200);
    later(60);
    expect((await list(bobur))[0]).toMatchObject({ isRinging: false, isAnswered: true });
    await join(bobur, id).expect(200);
  });

  it('[032-AC5] after the answer the window is closed in the other tabs too', async () => {
    const talk = await pair();
    const { id } = (await start(anna, talk).expect(201)).body.call;
    const first = await join(bobur, id).expect(200);
    expect((await list(bobur))[0]).toMatchObject({ isRinging: false, isIn: true });
    const second = await join(bobur, id).expect(200); // the other tab: LiveKit puts the first one out
    expect(second.body.token).toBe(first.body.token);
    expect(second.body.call.people).toHaveLength(2);
  });

  it('[032-AC7] ten people and not one more, also at the same moment', async () => {
    const people = await crowd(11);
    const talk = await group(anna, ...people);
    const { id } = (await start(anna, talk).expect(201)).body.call;
    for (const person of people.slice(0, 8)) await join(person, id).expect(200);
    const answers = await Promise.all(people.slice(8).map((person) => join(person, id)));
    expect(answers.map((res) => res.status).sort()).toEqual([200, 409, 409]);
    expect(answers.find((res) => res.status === 409)!.body.error.code).toBe('CALL_FULL');
    await ask(people[0]!, 'delete', `/calls/${id}/me`).expect(204);
    await join(people[0]!, id).expect(200); // the place is free again
  });

  it('[032-AC10] a busy person is not called and cannot begin another call', async () => {
    const [first, second] = [await pair(anna, bobur), await pair(anna, vera)];
    const third = await group(vera, anna, bobur);
    await start(anna, first).expect(201);
    expect((await start(vera, second).expect(409)).body.error.code).toBe('PERSON_BUSY');
    expect((await start(anna, second).expect(409)).body.error.code).toBe('IN_CALL');
    const { id } = (await start(vera, third).expect(201)).body.call;
    expect((await list(anna)).find((call: { id: string }) => call.id === id).isRinging).toBe(false);
    expect((await join(anna, id).expect(409)).body.error.code).toBe('IN_CALL');
  });
});

describe('the end', () => {
  it('[032-AC8] two people: when one leaves, the call ends and its length stays', async () => {
    const talk = await pair();
    const { id } = (await start(anna, talk).expect(201)).body.call;
    await join(bobur, id).expect(200);
    later(65);
    await leave(bobur, id).expect(204);
    await leave(bobur, id).expect(204); // twice is not an error
    vi.useRealTimers();
    expect(await list(anna)).toEqual([]);
    expect(inside.size).toBe(0);
    const line = await last(anna, talk);
    expect(line).toMatchObject({ event: 'CALL', sender: { username: 'anna' } });
    expect(line.durationSec).toBeGreaterThanOrEqual(65);
    expect(line.durationSec).toBeLessThan(70);
    expect((await messages(anna, talk)).items).toHaveLength(3); // one line
  });

  it('[032-AC8] a group: it ends with the last person', async () => {
    const talk = await group(anna, bobur, vera);
    const { id } = (await start(anna, talk).expect(201)).body.call;
    await join(bobur, id).expect(200);
    await leave(anna, id).expect(204);
    expect((await list(vera))[0].people).toHaveLength(1);
    await leave(bobur, id).expect(204);
    expect(await list(vera)).toEqual([]);
    expect((await last(vera, talk)).event).toBe('CALL');
  });

  it('[032-AC9] after 30 seconds without an answer it is missed and unread', async () => {
    const talk = await pair();
    const { number } = await write(anna, talk);
    for (const user of [anna, bobur]) await user.put(`/api/conversations/${talk}/read`, { number }).expect(204);
    await start(anna, talk).expect(201);
    later(28);
    await calls.endMissed();
    expect(await list(bobur)).toHaveLength(1);
    later(3);
    await calls.endMissed();
    vi.useRealTimers();
    expect(await list(bobur)).toEqual([]);
    expect((await last(bobur, talk)).event).toBe('MISSED');
    expect(await counts(bobur)).toEqual({ unread: 1, requests: 0 });
    expect(await counts(anna)).toEqual({ unread: 0, requests: 0 });
  });

  it('[032-AC9] the caller hangs up before the answer; an answered call is not news', async () => {
    const talk = await pair();
    const first = (await start(anna, talk).expect(201)).body.call;
    await leave(anna, first.id).expect(204);
    const missed = await last(bobur, talk);
    expect(missed.event).toBe('MISSED');
    await bobur.put(`/api/conversations/${talk}/read`, { number: missed.number }).expect(204);

    const second = (await start(anna, talk).expect(201)).body.call;
    await join(bobur, second.id).expect(200);
    await leave(anna, second.id).expect(204);
    expect(await counts(bobur)).toEqual({ unread: 0, requests: 0 });
  });

  it('[032-AC9] the call was answered, so the 30 seconds do not end it', async () => {
    const talk = await pair();
    const { id } = (await start(anna, talk).expect(201)).body.call;
    await join(bobur, id).expect(200);
    later(40);
    await calls.endMissed();
    expect(await list(anna)).toHaveLength(1);
  });
});

describe('the rights during a call', () => {
  /** A group call of Anna, Bobur and Vera, all really connected. */
  async function busyGroup() {
    const talk = await group(anna, bobur, vera);
    const first = await start(anna, talk).expect(201);
    const { id } = first.body.call;
    connect(first);
    const [second, third] = [connect(await join(bobur, id).expect(200)), connect(await join(vera, id).expect(200))];
    return { talk, id, bobur: second.identity, vera: third.identity };
  }
  const names = async (user: TestUser) => (await list(user))[0]?.people.map((person: { username: string }) => person.username);

  it('[032-AC11] nobody is put out without a reason', async () => {
    await busyGroup();
    await calls.checkAll();
    expect(await names(anna)).toEqual(['anna', 'bobur', 'vera']);
    expect(removed).toEqual([]);
  });

  it.each(['removed', 'banned', 'logged out', 'blocked', 'deleted'])('[032-AC11] a person who was %s is put out', async (what) => {
    const call = await busyGroup();
    if (what === 'removed') await anna.delete(`/api/conversations/${call.talk}/members/${bobur.id}`).expect(204);
    if (what === 'banned') await db.user.update({ where: { id: bobur.id }, data: { bannedAt: new Date() } });
    if (what === 'logged out') await bobur.post('/api/auth/logout').expect(204);
    if (what === 'blocked') await vera.put(`/api/users/${bobur.id}/block`).expect(204);
    if (what === 'deleted') await bobur.delete('/api/me', { password: PASSWORD }).expect(204);
    await calls.checkAll();
    expect(await names(anna)).toEqual(['anna', 'vera']);
    expect(removed).toEqual([call.bobur]);
    await calls.checkAll();
    expect(removed).toEqual([call.bobur, call.bobur]); // LiveKit still has him: we try again
  });

  it('[032-AC11] a block between two people ends their call', async () => {
    const talk = await pair();
    const first = await start(anna, talk).expect(201);
    connect(first);
    connect(await join(bobur, first.body.call.id).expect(200));
    await bobur.put(`/api/users/${anna.id}/block`).expect(204);
    await calls.checkAll();
    expect(inside.size).toBe(0);
    await start(anna, talk).expect(404);
  });

  it('[032-AC11] a group call with a blocked person inside is not shown and not open', async () => {
    const talk = await group(anna, bobur, vera);
    await vera.put(`/api/users/${anna.id}/block`).expect(204);
    const { id } = (await start(anna, talk).expect(201)).body.call;
    expect(await list(vera)).toEqual([]);
    await join(vera, id).expect(404);
    await start(vera, talk).expect(404);
    expect(await list(bobur)).toHaveLength(1);
  });

  it('[032-AC14] a lost person leaves after 30 seconds, a short break is not the end', async () => {
    const call = await busyGroup();
    await calls.checkAll();
    const [room] = [...inside.keys()] as [string];
    inside.set(room, inside.get(room)!.filter((identity) => identity !== call.vera));
    later(20);
    await calls.checkAll();
    expect(await names(anna)).toHaveLength(3);
    later(11);
    await calls.checkAll();
    expect(await names(anna)).toEqual(['anna', 'bobur']);
  });

  it('[032-AC14] a person with a token has 60 seconds to connect', async () => {
    const talk = await group(anna, bobur, vera);
    const first = await start(anna, talk).expect(201);
    connect(first);
    await join(bobur, first.body.call.id).expect(200);
    later(50);
    await calls.checkAll();
    expect(await names(anna)).toHaveLength(2);
    later(11);
    await calls.checkAll();
    expect(await names(anna)).toEqual(['anna']);
  });

  it('[032-AC14] LiveKit does not answer: a clear code, no secret and no call', async () => {
    isBroken = true;
    const talk = await pair();
    const { body } = await start(anna, talk).expect(503);
    expect(body).toEqual({ error: { code: 'CALLS_UNAVAILABLE' } });
    expect(await list(bobur)).toEqual([]);
    isBroken = false;
    await start(anna, talk).expect(201);
  });
});

describe('the keys of LiveKit', () => {
  const keys = { url: 'wss://example.livekit.cloud', apiKey: 'key', apiSecret: 'a-secret-of-enough-length-for-hs256' };

  it('[032-AC12] the token opens one room for a minute and gives only sound and video', async () => {
    const real = createCallRooms(keys, 'https://site.example');
    const token = await real.tokenFor('call-site.example-1', 'random');
    const grants = await new TokenVerifier(keys.apiKey, keys.apiSecret).verify(token);
    expect(grants.sub).toBe('random');
    expect(grants.video).toEqual({
      roomJoin: true, room: 'call-site.example-1', canSubscribe: true, canPublish: true, canPublishSources: ['camera', 'microphone'],
      canPublishData: false, canUpdateOwnMetadata: false,
    });
    const { exp, nbf } = JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()) as { exp: number; nbf: number };
    expect(exp - nbf).toBe(60);
    expect(real.prefix).toBe('call-site.example-');
  });

  it('[032-AC15] without the keys the calls are off and all the rest works', async () => {
    app = createApp(db, ORIGIN);
    const talk = await pair();
    expect((await ask(anna, 'get', '/calls').expect(200)).body).toEqual({ enabled: false, items: [] });
    expect((await start(anna, talk).expect(503)).body.error.code).toBe('CALLS_UNAVAILABLE');
  });

  it('[032-AC12] [032-AC15] half of the keys turns the calls off, and the log has only the name', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const load = (more: object) => loadConfig({ DATABASE_URL: 'x', ...more }).liveKit;
    expect(load({ LIVEKIT_URL: keys.url, LIVEKIT_API_KEY: 'key', LIVEKIT_API_SECRET: 'hush' })).toEqual({ url: keys.url, apiKey: 'key', apiSecret: 'hush' });
    expect(load({})).toBeUndefined();
    expect(log).not.toHaveBeenCalled();
    expect(load({ LIVEKIT_URL: keys.url, LIVEKIT_API_SECRET: 'hush' })).toBeUndefined();
    expect(load({ LIVEKIT_URL: 'https://hush', LIVEKIT_API_KEY: 'key', LIVEKIT_API_SECRET: 'hush' })).toBeUndefined();
    expect(log.mock.calls.flat().join()).toMatch(/LIVEKIT_API_KEY.*LIVEKIT_URL/);
    expect(log.mock.calls.flat().join()).not.toContain('hush');
    log.mockRestore();
  });
});
