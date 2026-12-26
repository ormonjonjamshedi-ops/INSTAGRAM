// Прямой эфир. Вместо LiveKit здесь подделка, но токены настоящие.
import { TokenVerifier } from 'livekit-server-sdk';
import request from 'supertest';
import { beforeEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/core/config.js';
import { createLives, type Lives } from '../src/modules/lives/lives.service.js';
import { siteMark } from '../src/modules/lives/lives.store.js';
import { createVideoRooms, type VideoRooms } from '../src/modules/lives/video-rooms.js';
import { app as appWithoutKeys, db, newUser, ORIGIN, type TestUser } from './support/people.js';
import { follow, setPrivate } from './support/talk.js';

const SECRET = 'a-secret-only-for-the-tests-0123456789';
const real = createVideoRooms({ url: 'wss://video.example', apiKey: 'test-key', apiSecret: SECRET });

let inRoom: Map<string, Set<string>>; // открытые комнаты и кто в них
let put: { person: string }[]; // кого вывели
let told: { people: string[]; message: Record<string, unknown> }[];
let problem: Error | undefined; // что отвечает LiveKit, когда он сломан
const work = async <T>(run: () => T): Promise<T> => {
  if (problem) throw problem;
  return run();
};
const rooms: VideoRooms = {
  url: real.url, tokenFor: real.tokenFor,
  open: (room) => work(() => void inRoom.set(room, new Set())),
  close: (room) => work(() => void inRoom.delete(room)),
  list: (start) => work(() => [...inRoom.keys()].filter((name) => name.startsWith(start))),
  people: (room) => work(() => [...(inRoom.get(room) ?? [])]),
  putOut: (room, person) => work(() => { inRoom.get(room)?.delete(person); put.push({ person }); }),
  tell: (_room, people, message) => work(() => void told.push({ people, message: message as Record<string, unknown> })),
};

let app: ReturnType<typeof createApp>;
let lives: Lives;
let anna: TestUser;
let bobur: TestUser;
beforeEach(async () => {
  inRoom = new Map();
  put = [];
  told = [];
  problem = undefined;
  lives = createLives(db, ORIGIN, rooms);
  app = createApp(db, ORIGIN, undefined, undefined, lives);
  await db.user.deleteMany();
  [anna, bobur] = [await newUser('anna'), await newUser('bobur')];
});

const ask = (user: { cookie: string }, method: 'get' | 'post' | 'delete', path = '', on = app) =>
  request(on)[method](`/api/lives${path}`).set('Origin', ORIGIN).set('Cookie', user.cookie);
const start = async (user: TestUser) => (await ask(user, 'post').expect(201)).body as { live: { id: string }; url: string; token: string };
/** Открывает токен и проверяет подпись, как это делает LiveKit. */
async function read(token: string) {
  const { video, sub, nbf, exp } = await new TokenVerifier('test-key', SECRET).verify(token);
  return { video, person: sub, life: exp! - nbf! };
}

it('[018-AC12] the token of a viewer cannot publish', async () => {
  const { live, token } = await start(anna);
  const { body } = await ask(bobur, 'post', `/${live.id}/viewers`).expect(201);
  expect(body.url).toBe('wss://video.example');

  const host = await read(token);
  const viewer = await read(body.token);
  expect(viewer.video).toEqual({ roomJoin: true, room: [...inRoom.keys()][0], canPublish: false, canPublishData: false, canSubscribe: true });
  expect(host.video).toEqual({
    roomJoin: true, room: [...inRoom.keys()][0], canPublish: true, canPublishData: false, canSubscribe: true, canPublishSources: ['camera', 'microphone'],
  });
  expect([host.life, viewer.life]).toEqual([60, 60]);
});

it('[018-AC12] LiveKit does not learn who the people are, and one person has one name', async () => {
  const { live, token } = await start(anna);
  const enter = async () => (await read((await ask(bobur, 'post', `/${live.id}/viewers`).expect(201)).body.token)).person;
  const [first, second] = [await enter(), await enter()];
  expect(first).toBe(second);
  expect([bobur.id, bobur.username]).not.toContain(first);
  expect([anna.id, anna.username, first]).not.toContain((await read(token)).person);
});

it('[018-AC12] a token is given only to a person who may see the owner', async () => {
  await setPrivate(anna);
  const { live } = await start(anna);
  const hidden = await ask(bobur, 'post', `/${live.id}/viewers`).expect(404);
  const missing = await ask(bobur, 'post', '/no-such-live/viewers').expect(404);
  expect(hidden.body).toEqual(missing.body);
  await ask(bobur, 'get', `/${live.id}`).expect(404);

  await follow(bobur, anna);
  await ask(bobur, 'post', `/${live.id}/viewers`).expect(404); // запрос ещё не принят
  await anna.post(`/api/me/follow-requests/${bobur.id}/accept`).expect(204);
  await ask(bobur, 'post', `/${live.id}/viewers`).expect(201);
});

it('[018-AC7] with a block both people get 404, not 403', async () => {
  const { live } = await start(anna);
  const missing = await ask(bobur, 'get', '/no-such-live').expect(404);
  for (const [who, whom] of [[anna, bobur], [bobur, anna]] as const) {
    await db.block.deleteMany();
    await db.block.create({ data: { blockerId: who.id, blockedId: whom.id } });
    expect((await ask(bobur, 'get', `/${live.id}`).expect(404)).body).toEqual(missing.body);
    await ask(bobur, 'post', `/${live.id}/viewers`).expect(404);
  }
});

it('[018-AC3] two computers and Render do not touch the rooms of each other', () => {
  const marks = [siteMark('http://localhost:5173', 'pc-1'), siteMark('http://localhost:5173', 'pc-2'), siteMark('https://lahza.example', 'a')];
  expect(new Set(marks).size).toBe(3);
  expect(siteMark('https://lahza.example', 'b')).toBe(marks[2]); // после deploy метка та же
  expect(marks.join()).not.toContain('pc-1');
});

it('[018-AC2] a second broadcast is refused, also when both come together', async () => {
  const answers = await Promise.all([ask(anna, 'post'), ask(anna, 'post')]);
  expect(answers.map(({ status }) => status).sort()).toEqual([201, 409]);
  const id = answers.find(({ status }) => status === 201)!.body.live.id;
  expect(answers.find(({ status }) => status === 409)!.body.error).toEqual({ code: 'ALREADY_LIVE', fields: { id } });
  expect(inRoom.size).toBe(1);
});

it('[018-AC3] only the owner ends it, and the room is closed', async () => {
  const { live } = await start(anna);
  await ask(bobur, 'delete', `/${live.id}`).expect(404);
  expect(inRoom.size).toBe(1);
  await ask(anna, 'delete', `/${live.id}`).expect(204);
  expect(inRoom.size).toBe(0);
  await ask(bobur, 'post', `/${live.id}/viewers`).expect(404);
  await start(anna);
});

it('[018-AC10] a guest gets 401 everywhere', async () => {
  const { live } = await start(anna);
  const guest = { cookie: '' };
  await ask(guest, 'post').expect(401);
  await ask(guest, 'get', `/${live.id}`).expect(401);
  await ask(guest, 'delete', `/${live.id}`).expect(401);
  await ask(guest, 'post', `/${live.id}/viewers`).expect(401);
  await ask(guest, 'get').expect(401);
  await ask(guest, 'post', `/${live.id}/comments`).expect(401);
  await ask(guest, 'post', `/${live.id}/hearts`).expect(401);
});

it('[018-AC21] the secret is in no answer, log or error', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  problem = new Error(`bad key test-key ${SECRET}`);
  const failed = await ask(anna, 'post').expect(503);
  expect(failed.body).toEqual({ error: { code: 'LIVE_UNAVAILABLE' } });
  problem = undefined;
  const started = await start(anna); // неудача не оставила за собой эфир
  expect(JSON.stringify([started, log.mock.calls])).not.toContain(SECRET);
  log.mockRestore();
});

it('[018-AC21] without the keys the server works and only the broadcast is off', async () => {
  await ask(anna, 'post', '', appWithoutKeys).expect(503);
  await anna.get('/api/me').expect(200);

  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const all = { LIVEKIT_URL: 'wss://video.example', LIVEKIT_API_KEY: 'key', LIVEKIT_API_SECRET: SECRET };
  const liveKit = (changes: object) => loadConfig({ DATABASE_URL: 'x', ...all, ...changes }).liveKit;
  expect(liveKit({})).toEqual({ url: 'wss://video.example', apiKey: 'key', apiSecret: SECRET });
  expect(liveKit({ LIVEKIT_URL: '', LIVEKIT_API_KEY: '', LIVEKIT_API_SECRET: '' })).toBeUndefined();
  expect(log).not.toHaveBeenCalled();
  expect(liveKit({ LIVEKIT_API_KEY: '' })).toBeUndefined();
  expect(liveKit({ LIVEKIT_URL: SECRET })).toBeUndefined();
  expect(log.mock.calls.flat().map((text) => String(text).split(': ')[1])).toEqual(['LIVEKIT_API_KEY', 'LIVEKIT_URL']);
  expect(log.mock.calls.flat().join()).not.toContain(SECRET);
  log.mockRestore();
});

/** Человек с этим токеном подключился к LiveKit. */
async function join(token: string): Promise<string> {
  const { person, video } = await read(token);
  inRoom.get(video!.room!)!.add(person!);
  return person!;
}
/** Берёт токен и входит. */
const watch = async (user: TestUser, id: string) => join((await ask(user, 'post', `/${id}/viewers`).expect(201)).body.token);
const onAir = async (user: TestUser) => {
  const { live, token } = await start(user);
  return { id: live.id, host: await join(token) };
};
const later = (seconds: number) => Date.now() + seconds * 1000;
const say = (user: TestUser, id: string, text: string) => ask(user, 'post', `/${id}/comments`).send({ text });

it('[018-AC8] a viewer who lost the right is put out, the others stay', async () => {
  const cora = await newUser('cora');
  const { id } = await onAir(anna);
  const [bad, good] = [await watch(bobur, id), await watch(cora, id)];
  await lives.sweep(later(10));
  expect(put).toEqual([]);

  await db.block.create({ data: { blockerId: anna.id, blockedId: bobur.id } });
  await lives.sweep(later(20));
  expect(put).toEqual([{ person: bad }]);
  expect([...inRoom.values()][0]!.has(good)).toBe(true);
  await ask(bobur, 'post', `/${id}/viewers`).expect(404); // новый токен не дают
});

it.each([
  ['the account is closed', async () => { await setPrivate(anna); }],
  ['the viewer logs out', async () => { await bobur.post('/api/auth/logout'); }],
  ['the viewer is banned', async () => { await db.user.update({ where: { id: bobur.id }, data: { bannedAt: new Date() } }); }],
])('[018-AC8] put out when %s', async (_why, lose) => {
  const { id } = await onAir(anna);
  const person = await watch(bobur, id);
  await lose();
  await lives.sweep(later(10));
  expect(put).toEqual([{ person }]);
});

it('[018-AC8] LiveKit did not answer once: the next pass puts the viewer out', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { id } = await onAir(anna);
  const person = await watch(bobur, id);
  await setPrivate(anna);
  problem = new Error('no answer');
  await lives.sweep(later(10));
  expect(put).toEqual([]);
  problem = undefined;
  await lives.sweep(later(20));
  expect(put).toEqual([{ person }]);
  log.mockRestore();
});

it('[018-AC8] the old token does not let them back', async () => {
  const { id } = await onAir(anna);
  const person = await watch(bobur, id);
  await setPrivate(anna);
  await lives.sweep(later(10));
  [...inRoom.values()][0]!.add(person); // как будто LiveKit всё же пустил его
  await lives.sweep(later(20));
  expect(put).toEqual([{ person }, { person }]);
});

it('[018-AC4] 30 seconds without the owner end it, [018-AC13] a short break does not', async () => {
  const { id, host } = await onAir(anna);
  const room = [...inRoom.values()][0]!;
  await lives.sweep(later(10));
  room.delete(host);
  await lives.sweep(later(35));
  await ask(bobur, 'get', `/${id}`).expect(200);
  room.add(host);
  await lives.sweep(later(39));
  room.delete(host);
  await lives.sweep(later(68));
  await ask(bobur, 'get', `/${id}`).expect(200);
  await lives.sweep(later(70));
  await ask(bobur, 'get', `/${id}`).expect(404);
  expect(inRoom.size).toBe(0);
});

it('[018-AC4] an owner who logs out ends it', async () => {
  const { id } = await onAir(anna);
  await anna.post('/api/auth/logout');
  await lives.sweep(later(10));
  await ask(bobur, 'get', `/${id}`).expect(404);
});

it('[018-AC9] the sixth viewer is refused, also when they come together', async () => {
  const people = await Promise.all(['viewer1', 'viewer2', 'viewer3', 'viewer4', 'viewer5', 'viewer6'].map((name) => newUser(name)));
  const { id } = await onAir(anna);
  const answers = await Promise.all(people.map((user) => ask(user, 'post', `/${id}/viewers`)));
  expect(answers.map(({ status }) => status).sort()).toEqual([201, 201, 201, 201, 201, 409]);
  expect(answers.find(({ status }) => status === 409)!.body.error.code).toBe('LIVE_FULL');
  const inside = people[answers.findIndex(({ status }) => status === 201)]!;
  await ask(inside, 'post', `/${id}/viewers`).expect(201); // своё место за мной и во втором табе
});

it('[018-AC9] a seat waits 60 seconds for its person', async () => {
  const people = await Promise.all(['viewer1', 'viewer2', 'viewer3', 'viewer4', 'viewer5'].map((name) => newUser(name)));
  const { id } = await onAir(anna);
  for (const user of people) await ask(user, 'post', `/${id}/viewers`).expect(201); // взяли токен и не вошли
  await lives.sweep(later(50));
  await ask(bobur, 'post', `/${id}/viewers`).expect(409);
  await lives.sweep(later(62));
  await ask(bobur, 'post', `/${id}/viewers`).expect(201);
});

it('[018-AC6] LIVE is for the people I follow, [018-AC7] and a blocked person has no LIVE', async () => {
  const items = async () => (await ask(bobur, 'get').expect(200)).body;
  expect(await items()).toEqual({ enabled: true, items: [] });
  const { id } = await onAir(anna);
  expect((await items()).items).toEqual([]); // открытый аккаунт, но я не подписан
  await follow(bobur, anna);
  expect((await items()).items).toMatchObject([{ id, author: { username: 'anna' }, isMine: false }]);

  await db.block.create({ data: { blockerId: bobur.id, blockedId: anna.id } });
  expect((await items()).items).toEqual([]);
  await db.block.deleteMany();
  await ask(anna, 'delete', `/${id}`).expect(204);
  expect((await items()).items).toEqual([]);
});

it('[018-AC6] a request that waits shows no LIVE', async () => {
  await setPrivate(anna);
  await onAir(anna);
  await follow(bobur, anna);
  expect((await ask(bobur, 'get').expect(200)).body.items).toEqual([]);
});

it('[018-AC16] a comment reaches everybody here, and the author comes from the session', async () => {
  const { id, host } = await onAir(anna);
  const viewer = await watch(bobur, id);
  await ask(bobur, 'post', `/${id}/comments`).send({ text: '  Салом!  ', author: { username: 'anna' } }).expect(204);
  expect(told).toHaveLength(1);
  expect(told[0]!.people.sort()).toEqual([host, viewer].sort());
  expect(told[0]!.message).toMatchObject({ kind: 'comment', text: 'Салом!', author: { id: bobur.id, username: 'bobur' } });
});

it('[018-AC16] only people in the broadcast write, with 1 to 200 characters', async () => {
  const { id } = await onAir(anna);
  await say(bobur, id, 'hi').expect(404); // ещё не вошёл
  await watch(bobur, id);
  await say(bobur, id, '   ').expect(400);
  await say(bobur, id, 'a'.repeat(201)).expect(400);
  await say(bobur, id, 'a'.repeat(200)).expect(204);
  await say(bobur, id, 'two').expect(204);
  await say(bobur, id, 'three').expect(429); // не больше двух в секунду
  expect(told).toHaveLength(2);
});

it('[018-AC16] two viewers with a block do not see the comments of each other', async () => {
  const cora = await newUser('cora');
  const { id, host } = await onAir(anna);
  const [first, second] = [await watch(bobur, id), await watch(cora, id)];
  await db.block.create({ data: { blockerId: cora.id, blockedId: bobur.id } });
  await say(bobur, id, 'from bobur').expect(204);
  await say(cora, id, 'from cora').expect(204);
  expect(told.map(({ people }) => people.sort())).toEqual([[host, first].sort(), [host, second].sort()]);
});

it('[018-AC17] a heart reaches everybody, five in a second', async () => {
  const { id, host } = await onAir(anna);
  const viewer = await watch(bobur, id);
  for (let i = 0; i < 5; i += 1) await ask(bobur, 'post', `/${id}/hearts`).expect(204);
  await ask(bobur, 'post', `/${id}/hearts`).expect(429);
  expect(told).toHaveLength(5);
  expect(told[0]!.people.sort()).toEqual([host, viewer].sort());
  expect(Object.keys(told[0]!.message).sort()).toEqual(['id', 'kind']);
});

it('[018-AC3] a restart of the server closes the old rooms, and only its own', async () => {
  await onAir(anna);
  const [old] = [...inRoom.keys()];
  inRoom.set('lahza.example/other', new Set());
  const restarted = createLives(db, ORIGIN, rooms);
  await restarted.closeOld();
  expect([...inRoom.keys()]).toEqual(['lahza.example/other']);
  expect(old).toBeTruthy();

  await lives.closeOld(); // свои идущие эфиры не трогает
  await onAir(bobur);
  await lives.closeOld();
  expect(inRoom.size).toBe(2);
});

it('[018-AC21] without the keys the list says so', async () => {
  expect((await ask(anna, 'get', '', appWithoutKeys).expect(200)).body).toEqual({ enabled: false, items: [] });
});
