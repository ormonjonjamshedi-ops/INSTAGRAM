// Voice messages: the server itself looks at the type and the length of the sound.
import { beforeEach, expect, it } from 'vitest';
import { app, db, newUser, ORIGIN, png, upload, uploadVideo, type TestUser } from './support/people.js';
import request from 'supertest';
import { messages, open, send } from './support/talk.js';
import { sound, uploadVoice } from './support/voice.js';

let anna: TestUser;
let bobur: TestUser;
beforeEach(async () => {
  await db.conversation.deleteMany();
  await db.user.deleteMany();
  [anna, bobur] = [await newUser('anna'), await newUser('bobur')];
});

it.each([['webm', 'audio/webm'], ['ogg', 'audio/ogg'], ['mp4', 'audio/mp4']] as const)('[013-AC35] [013-AC10] %s is taken and its real length is kept', async (kind, mimeType) => {
  const file = await sound(kind, 12);
  const { body } = await uploadVoice(anna, file, 'text/plain').expect(201); // the header is not believed
  const talk = await open(anna, bobur);
  await send(anna, talk, { mediaId: body.media.id }).expect(201);

  const { items: [message] } = await messages(bobur, talk);
  expect(message).toMatchObject({ kind: 'FILE', text: null, file: { id: body.media.id, kind: 'AUDIO', url: `/api/media/${body.media.id}` } });
  expect(message.file.durationSec).toBeCloseTo(12, 0);
  const res = await bobur.get(message.file.url).expect(200);
  expect(res.headers['content-type']).toBe(mimeType);
  expect(res.body).toEqual(file);
});

it('[013-AC35] 60 seconds pass, 61 do not', async () => {
  await uploadVoice(anna, await sound('webm', 60.4)).expect(201); // the recorder never stops exactly at 60
  const { body } = await uploadVoice(anna, await sound('webm', 61)).expect(400);
  expect(body.error.code).toBe('TOO_LONG');
  await uploadVoice(anna, await sound('mp4', 61)).expect(400);
  expect(await db.media.count()).toBe(1);
});

it('[013-AC35] another type is refused', async () => {
  const refused = [
    png(), Buffer.alloc(0), Buffer.from('just a text'), (await sound('webm', 5)).subarray(0, 60),
    await sound('mp4Opus', 5), await sound('webm', 5, true), await sound('webm', 0),
  ];
  for (const file of refused) {
    const { body } = await uploadVoice(anna, file);
    expect(body.error?.code).toBe('FILE_TYPE');
  }
  expect(await db.media.count()).toBe(0);
});

it('[013-AC35] more than 3 MB is refused', async () => {
  const { body } = await uploadVoice(anna, Buffer.concat([await sound('webm', 5), Buffer.alloc(3 * 1024 * 1024)])).expect(413);
  expect(body.error.code).toBe('FILE_TOO_LARGE');
});

it('[013-AC35] a guest cannot send a voice, a voice cannot be an avatar or a part of a post', async () => {
  const file = await sound('webm', 3);
  await request(app).post('/api/media/voice').set('Origin', ORIGIN).send(file).expect(401);
  const { body } = await uploadVoice(anna, file).expect(201);
  await anna.put('/api/me/avatar', { mediaId: body.media.id }).expect(404);
  await anna.post('/api/posts', { caption: '', mediaIds: [body.media.id] }).expect(400);
  await upload(anna, png()).expect(201); // photos and videos go their old way
  await uploadVideo(anna).expect(201);
});
