// Прямой эфир. Вместо LiveKit здесь подделка, но токены настоящие.
import { TokenVerifier } from 'livekit-server-sdk';
import request from 'supertest';
import { beforeEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/core/config.js';
import { siteMark } from '../src/modules/lives/lives.store.js';
import { createVideoRooms, type VideoRooms } from '../src/modules/lives/video-rooms.js';
import { app as appWithoutKeys, db, newUser, ORIGIN, type TestUser } from './support/people.js';
import { follow, setPrivate } from './support/talk.js';

const SECRET = 'a-secret-only-for-the-tests-0123456789';
const real = createVideoRooms({ url: 'wss://video.example', apiKey: 'test-key', apiSecret: SECRET });

let opened: string[];
let problem: Error | undefined; // что отвечает LiveKit, когда он сломан
const work = async (room: string, list: () => void) => {
  if (problem) throw problem;
  opened = opened.filter((name) => name !== room);
  list();
};
const rooms: VideoRooms = {
  url: real.url, tokenFor: real.tokenFor,
  open: (room) => work(room, () => opened.push(room)),
  close: (room) => work(room, () => {}),
};

let app: ReturnType<typeof createApp>;
let anna: TestUser;
let bobur: TestUser;
beforeEach(async () => {
  opened = [];
  problem = undefined;
  app = createApp(db, ORIGIN, rooms);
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
  expect(viewer.video).toEqual({ roomJoin: true, room: opened[0], canPublish: false, canPublishData: false, canSubscribe: true });
  expect(host.video).toEqual({
    roomJoin: true, room: opened[0], canPublish: true, canPublishData: false, canSubscribe: true, canPublishSources: ['camera', 'microphone'],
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
  expect(opened).toHaveLength(1);
});

it('[018-AC3] only the owner ends it, and the room is closed', async () => {
  const { live } = await start(anna);
  await ask(bobur, 'delete', `/${live.id}`).expect(404);
  expect(opened).toHaveLength(1);
  await ask(anna, 'delete', `/${live.id}`).expect(204);
  expect(opened).toEqual([]);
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
