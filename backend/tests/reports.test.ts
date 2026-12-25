// Reports: from whom, about what, and nobody but the admin learns about them.
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, expect, it } from 'vitest';
import { app, db, newUser, ORIGIN, png, upload, type TestUser } from './support/people.js';

let anna: TestUser;
let bobur: TestUser;
let postId: string;
let commentId: string;
beforeEach(async () => {
  await db.user.deleteMany();
  [anna, bobur] = [await newUser('anna'), await newUser('bobur')];
  const { body: file } = await upload(bobur, png());
  postId = (await bobur.post('/api/posts', { caption: 'x', mediaIds: [file.media.id] }).expect(201)).body.post.id;
  commentId = (await bobur.post(`/api/posts/${postId}/comments`, { text: 'bad' }).expect(201)).body.comment.id;
});

const report = (user: TestUser, kind: string, id: unknown, reason = 'SPAM') => user.post('/api/reports', { kind, id, reason });
const targets = () => [['POST', postId], ['COMMENT', commentId], ['USER', bobur.id]] as const;

it('[017-AC13] a post, a comment and an account are saved as new reports with the reason', async () => {
  await report(anna, 'POST', postId, 'SPAM').expect(204);
  await report(anna, 'COMMENT', commentId, 'ABUSE').expect(204);
  await report(anna, 'USER', bobur.id, 'INAPPROPRIATE').expect(204);
  const same = { status: 'NEW', closedAt: null, reporterId: anna.id, accusedId: bobur.id };
  expect(await db.report.findMany({ orderBy: { createdAt: 'asc' } })).toMatchObject([
    { ...same, kind: 'POST', reason: 'SPAM', postId, commentId: null },
    { ...same, kind: 'COMMENT', reason: 'ABUSE', postId: null, commentId },
    { ...same, kind: 'USER', reason: 'INAPPROPRIATE', postId: null, commentId: null },
  ]);
});

it('[017-AC13] a wrong kind, reason or id is refused, a guest gets 401', async () => {
  await report(anna, 'MESSAGE', postId).expect(400);
  await report(anna, 'POST', postId, 'BORING').expect(400);
  await report(anna, 'POST', 5).expect(400);
  await report(anna, 'POST', '\0').expect(400);
  await request(app).post('/api/reports').set('Origin', ORIGIN).send({ kind: 'POST', id: postId, reason: 'SPAM' }).expect(401);
  expect(await db.report.count()).toBe(0);
});

it('[017-AC14] nobody reports his own things', async () => {
  for (const [kind, id] of targets()) {
    expect((await report(bobur, kind, id).expect(400)).body.error.code).toBe('CANNOT_REPORT_SELF');
  }
});

it('[017-AC14] hidden and missing things give the same answer', async () => {
  const missing = await report(anna, 'POST', randomUUID()).expect(404);
  await bobur.put('/api/me/privacy', { isPrivate: true }).expect(200);
  for (const [kind, id] of targets().slice(0, 2)) {
    expect((await report(anna, kind, id).expect(404)).body).toEqual(missing.body);
    await report(anna, kind, randomUUID()).expect(404);
  }
  await report(anna, 'USER', bobur.id).expect(204); // the account itself is seen by everybody
  await bobur.put(`/api/users/${anna.id}/block`).expect(204);
  await db.report.deleteMany();
  for (const [kind, id] of targets()) await report(anna, kind, id).expect(404);
  await report(anna, 'USER', randomUUID()).expect(404);
  expect(await db.report.count()).toBe(0);
});

it('[017-AC15] a second report of the same thing is not saved while the first one is new', async () => {
  await Promise.all([1, 2, 3].map(() => report(anna, 'POST', postId).expect(204)));
  await report(anna, 'POST', postId, 'OTHER').expect(204);
  expect(await db.report.findMany()).toMatchObject([{ reason: 'SPAM' }]);
  await db.report.updateMany({ data: { status: 'REJECTED' } });
  await report(anna, 'POST', postId).expect(204);
  expect(await db.report.count()).toBe(2);
});

it('[017-AC16] the owner notices nothing', async () => {
  const look = async () => Promise.all(['/api/me', '/api/feed', `/api/posts/${postId}`, `/api/posts/${postId}/comments`, '/api/users/bobur', '/api/conversations?box=main']
    .map(async (path) => (await bobur.get(path).expect(200)).body));
  const before = await look();
  for (const [kind, id] of targets()) await report(anna, kind, id).expect(204);
  expect(await look()).toEqual(before);
});
