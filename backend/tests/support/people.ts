// Small helpers for the tests: make a user, send requests as that user.
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/core/prisma.js';

export const ORIGIN = 'http://localhost:5173';
export const PASSWORD = 'first-password';
export const app = createApp();
export const db = prisma();

let count = 0;

/** Registers a new user. Example: const anna = await newUser('anna'); await anna.get('/api/me') */
export async function newUser(username: string) {
  count += 1;
  const person = { fullName: `Name ${username}`, username, phone: `+99290${1000000 + count}`, email: `${username}@example.com`, password: PASSWORD };
  const res = await request(app).post('/api/auth/register').set('Origin', ORIGIN).send(person);
  if (res.status !== 201) throw new Error(`registration failed: ${JSON.stringify(res.body)}`);
  const cookie = String(res.headers['set-cookie']?.[0]).split(';')[0]!;

  const send = (method: 'get' | 'post' | 'put' | 'patch' | 'delete') => (path: string, body?: object) => {
    const call = request(app)[method](path).set('Origin', ORIGIN).set('Cookie', cookie);
    return body ? call.send(body) : call;
  };
  return {
    ...person, cookie, id: res.body.user.id as string,
    get: send('get'), post: send('post'), put: send('put'), patch: send('patch'), delete: send('delete'),
  };
}
export type TestUser = Awaited<ReturnType<typeof newUser>>;

const PNG_START = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** A file that looks like a PNG and has the wanted size. */
export const png = (size = 100) => Buffer.concat([PNG_START, Buffer.alloc(size - PNG_START.length)]);

/** A file that starts like an MP4 and has the wanted size. Every byte after the start is its own number, 0 to 250. */
export const mp4 = (size = 1000, brand = 'isom') => {
  const file = Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 251));
  const whole = Buffer.concat([file, Buffer.alloc(Math.max(0, size - file.length))]).subarray(0, size);
  whole.write(`ftyp${brand}`, 4, 'latin1');
  return whole;
};
export const uploadVideo = (user: TestUser, file = mp4(), query = 'width=1280&height=720&durationSec=12.5') =>
  upload(user, file, 'video/mp4', query);

export const upload = (user: TestUser, file: Buffer, type = 'image/png', query = 'width=100&height=80') =>
  request(app).post(`/api/media?${query}`).set('Origin', ORIGIN).set('Cookie', user.cookie).set('Content-Type', type).send(file);

/** Uploads a photo and makes it the avatar. Returns the id of the file. */
export async function setAvatar(user: TestUser): Promise<string> {
  const { body } = await upload(user, png());
  await user.put('/api/me/avatar', { mediaId: body.media.id }).expect(200);
  return body.media.id as string;
}
