// The admin: what he sees, what he may do, and that nobody else can.
import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { startLive } from '../src/modules/live/live.server.js';
import { app, db, newUser, ORIGIN, PASSWORD, png, setAvatar, upload, type TestUser } from './support/people.js';
import { open, write } from './support/talk.js';

let server: Server;
beforeAll(async () => {
  server = createServer(app);
  startLive(server, db, ORIGIN);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
});
afterAll(() => server.close());

let admin: TestUser;
let anna: TestUser; // she reports
let bobur: TestUser; // he is reported
beforeEach(async () => {
  await db.conversation.deleteMany();
  await db.user.deleteMany();
  [admin, anna, bobur] = [await newUser('admin'), await newUser('anna'), await newUser('bobur')];
  await db.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });
});

async function newPost(author: TestUser, caption = 'bad post') {
  const { body: file } = await upload(author, png());
  const { body } = await author.post('/api/posts', { caption, mediaIds: [file.media.id] }).expect(201);
  return { id: body.post.id as string, file: file.media.url as string };
}
const newComment = async (author: TestUser, postId: string) =>
  (await author.post(`/api/posts/${postId}/comments`, { text: 'bad comment' }).expect(201)).body.comment.id as string;
const report = (user: TestUser, kind: string, id: string) => user.post('/api/reports', { kind, id, reason: 'ABUSE' }).expect(204);
const list = async (box = 'new', query = '') => (await admin.get(`/api/admin/reports?box=${box}${query}`).expect(200)).body;
const decide = (id: string, what: 'delete' | 'reject' | 'ban', user = admin) => user.post(`/api/admin/reports/${id}/${what}`);
const login = (password = PASSWORD) =>
  request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ email: bobur.email, password });

describe('rights', () => {
  it('[017-AC24] a guest gets 401 and a usual person 404 at every address', async () => {
    await report(anna, 'USER', bobur.id);
    const id = (await list()).items[0].id;
    const calls = [
      ['get', '/api/admin/reports?box=new'], ['get', '/api/admin/banned'], ['delete', `/api/admin/banned/${bobur.id}`],
      ...(['delete', 'reject', 'ban'] as const).map((what) => ['post', `/api/admin/reports/${id}/${what}`] as const),
    ] as const;
    for (const [method, path] of calls) {
      await request(app)[method](path).set('Origin', ORIGIN).expect(401);
      expect((await anna[method](path).expect(404)).body).toEqual({ error: { code: 'NOT_FOUND' } });
    }
    expect((await list()).items).toHaveLength(1);
  });

  it('[017-AC24] the site learns from /api/me who is an admin, other people do not', async () => {
    expect((await admin.get('/api/me')).body.user.isAdmin).toBe(true);
    expect((await anna.get('/api/me')).body.user).toMatchObject({ isAdmin: false });
    expect((await anna.get('/api/me')).body.user).not.toHaveProperty('role');
    expect(JSON.stringify((await anna.get('/api/users/admin')).body)).not.toMatch(/ADMIN|isAdmin/);
  });

  it('[017-AC25] no request makes a person an admin', async () => {
    for (const extra of [{ role: 'ADMIN' }, { isAdmin: true }]) {
      await anna.patch('/api/me', { bio: 'x', ...extra });
      await request(app).post('/api/auth/register').set('Origin', ORIGIN)
        .send({ fullName: 'V', username: `v${Object.keys(extra)[0]!.toLowerCase()}`, phone: `+99293000000${extra.role ? 1 : 2}`, email: `v${extra.role ?? 'x'}@x.tj`, password: PASSWORD, ...extra });
    }
    expect(await db.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } })).toEqual([{ id: admin.id }]);
  });

  it('[017-AC25] an admin cannot be banned, the report stays', async () => {
    await report(anna, 'USER', admin.id);
    const { items: [row] } = await list();
    expect(row.accused.isAdmin).toBe(true);
    expect((await decide(row.id, 'ban').expect(403)).body.error.code).toBe('CANNOT_BAN_ADMIN');
    await admin.get('/api/me').expect(200);
    expect((await list()).items).toHaveLength(1);
  });
});

describe('the list', () => {
  it('[017-AC17] shows the thing, its owner and the reason, but no private data and not who has reported', async () => {
    const post = await newPost(bobur);
    const commentId = await newComment(bobur, post.id);
    await report(anna, 'POST', post.id);
    await report(anna, 'COMMENT', commentId);
    await report(anna, 'USER', bobur.id);
    const { items } = await list();
    const accused = { id: bobur.id, username: 'bobur', fullName: 'Name bobur', avatarUrl: null, isBanned: false, isAdmin: false };
    const row = { id: expect.any(String), reason: 'ABUSE', status: 'NEW', createdAt: expect.any(String), accused, post: null, comment: null };
    expect(items).toEqual([
      { ...row, kind: 'POST', post: expect.objectContaining({ id: post.id, caption: 'bad post' }) },
      { ...row, kind: 'COMMENT', comment: { id: commentId, text: 'bad comment', photo: null } },
      { ...row, kind: 'USER' },
    ]);
    const text = JSON.stringify(items);
    for (const secret of [anna.id, 'anna', bobur.email, bobur.phone, 'birthDate']) expect(text).not.toContain(secret);
  });

  it('[017-AC17] new ones: the oldest first; closed ones apart; ten at a time', async () => {
    const make = (count: number, status: 'NEW' | 'RESOLVED') => db.report.createMany({
      data: Array.from({ length: count }, (_, i) => ({
        kind: 'USER' as const, reason: 'SPAM' as const, status, accusedId: bobur.id, reporterId: anna.id,
        createdAt: new Date(Date.UTC(2026, 0, 1 + Math.ceil(i / 3))), closedAt: status === 'NEW' ? null : new Date(Date.UTC(2026, 1, 1 + Math.ceil(i / 3))),
      })),
    });
    await make(12, 'NEW');
    await make(11, 'RESOLVED');
    for (const [box, count, direction] of [['new', 12, 1], ['closed', 11, -1]] as const) {
      const first = await list(box);
      const second = await list(box, `&cursor=${first.nextCursor}`);
      const all = [...first.items, ...second.items];
      expect(first.items).toHaveLength(10);
      expect(second.nextCursor).toBeNull();
      expect(new Set(all.map((row) => row.id)).size).toBe(count);
      const dates = all.map((row) => Date.parse(row.createdAt) * direction);
      expect(dates).toEqual([...dates].sort((a, b) => a - b));
    }
    await admin.get('/api/admin/reports?box=other').expect(400);
  });

  it('[017-AC18] a reported post of a private account that has blocked the admin is shown, the rest of the account is not', async () => {
    const [bad, other] = [await newPost(bobur), await newPost(bobur, 'other')];
    const avatar = await setAvatar(bobur);
    await report(anna, 'POST', bad.id);
    await bobur.put('/api/me/privacy', { isPrivate: true }).expect(200);
    await bobur.put(`/api/users/${admin.id}/block`).expect(204);
    expect((await list()).items[0].post).toMatchObject({ id: bad.id, media: [{ url: bad.file }] });
    await admin.get(bad.file).expect(200);
    await admin.get(`/api/media/${avatar}`).expect(200);
    await admin.get(other.file).expect(404);
    await admin.get(`/api/posts/${other.id}`).expect(404);
    await admin.get('/api/users/bobur/posts').expect(404);
    await anna.get(bad.file).expect(404); // a report opens nothing for the one who has sent it
  });

  it('[017-AC18] the admin does not read private messages', async () => {
    const talk = await open(anna, bobur);
    await write(anna, talk, 'very secret');
    await report(anna, 'USER', bobur.id);
    expect(JSON.stringify(await list())).not.toContain('secret');
    await admin.get(`/api/conversations/${talk}/messages`).expect(404);
  });
});

describe('decisions', () => {
  it('[017-AC19] deleting a post or a comment closes all new reports about it, and only them', async () => {
    const [bad, other] = [await newPost(bobur), await newPost(bobur)];
    const commentId = await newComment(bobur, other.id);
    const vera = await newUser('vera');
    for (const user of [anna, vera]) for (const [kind, id] of [['POST', bad.id], ['COMMENT', commentId], ['POST', other.id]] as const) await report(user, kind, id);
    const { items } = await list();
    await decide(items.find((row: { post?: { id: string } }) => row.post?.id === bad.id).id, 'delete').expect(204);
    await decide(items.find((row: { kind: string }) => row.kind === 'COMMENT').id, 'delete').expect(204);
    expect(await db.post.findMany({ select: { id: true } })).toEqual([{ id: other.id }]);
    expect(await db.comment.count()).toBe(0);
    expect((await list()).items.map((row: { post: { id: string } }) => row.post.id)).toEqual([other.id, other.id]);
    const closed = await list('closed');
    expect(closed.items).toHaveLength(4);
    expect(closed.items[0]).toMatchObject({ status: 'RESOLVED', post: null, comment: null });
  });

  it('[017-AC19] an account cannot be deleted this way', async () => {
    await report(anna, 'USER', bobur.id);
    await decide((await list()).items[0].id, 'delete').expect(400);
    expect(await db.user.count({ where: { id: bobur.id } })).toBe(1);
  });

  it('[017-AC20] rejecting closes the reports and touches nothing', async () => {
    const post = await newPost(bobur);
    await report(anna, 'POST', post.id);
    await report(await newUser('vera'), 'POST', post.id);
    await decide((await list()).items[0].id, 'reject').expect(204);
    expect((await list()).items).toEqual([]);
    expect((await list('closed')).items.map((row: { status: string }) => row.status)).toEqual(['REJECTED', 'REJECTED']);
    await anna.get(`/api/posts/${post.id}`).expect(200);
  });

  it('[017-AC26] a closed report, a missing one, and a thing that is gone already', async () => {
    const [post, gone] = [await newPost(bobur), await newPost(bobur)];
    await report(anna, 'POST', post.id);
    await report(anna, 'POST', gone.id);
    await bobur.delete(`/api/posts/${gone.id}`).expect(204);
    const { items } = await list();
    await decide(items[0].id, 'reject').expect(204);
    for (const what of ['delete', 'reject', 'ban'] as const) {
      expect((await decide(items[0].id, what).expect(409)).body.error.code).toBe('ALREADY_CLOSED');
      await decide(randomUUID(), what).expect(404);
    }
    expect(items[1].post).toBeNull();
    await decide(items[1].id, 'delete').expect(404);
    await decide(items[1].id, 'reject').expect(204);
    await anna.get(`/api/posts/${post.id}`).expect(200);
    await bobur.get('/api/me').expect(200);
  });

  it('[017-AC26] two decisions at the same moment: only one counts', async () => {
    const post = await newPost(bobur);
    await report(anna, 'POST', post.id);
    const { items: [row] } = await list();
    const answers = await Promise.all([decide(row.id, 'delete'), decide(row.id, 'reject'), decide(row.id, 'ban')]);
    expect(answers.map((res) => res.status).sort()).toEqual([204, 409, 409]);
  });
});

describe('the ban', () => {
  async function ban() {
    await report(anna, 'USER', bobur.id);
    await decide((await list()).items[0].id, 'ban').expect(204);
  }

  it('[017-AC21] every browser of the person is out at once, his posts and comments stay', async () => {
    const post = await newPost(bobur);
    const commentId = await newComment(bobur, post.id);
    const phone = String((await login().expect(200)).headers['set-cookie']?.[0]).split(';')[0]!;
    const { body: { ticket } } = await bobur.post('/api/live/ticket').expect(200);
    const line = new WebSocket(`ws://127.0.0.1:${(server.address() as AddressInfo).port}/api/live`, { origin: ORIGIN });
    let state = '';
    line.on('open', () => line.send(ticket));
    line.on('message', () => { state = 'ready'; });
    line.on('close', () => { state = 'closed'; });
    await vi.waitFor(() => expect(state).toBe('ready'));

    await ban();
    await vi.waitFor(() => expect(state).toBe('closed'));
    await bobur.get('/api/me').expect(401);
    await request(app).get('/api/me').set('Cookie', phone).expect(401);
    expect(await db.session.count({ where: { userId: bobur.id } })).toBe(0);
    await anna.get(`/api/posts/${post.id}`).expect(200);
    expect((await anna.get(`/api/posts/${post.id}/comments`)).body.items[0].id).toBe(commentId);
    expect((await list('closed')).items[0]).toMatchObject({ status: 'RESOLVED', accused: { isBanned: true } });
  });

  it('[017-AC21] a session made at the moment of the ban does not work', async () => {
    await db.user.update({ where: { id: bobur.id }, data: { bannedAt: new Date() } }); // his old session is still in the database
    await bobur.get('/api/me').expect(401);
    await bobur.post('/api/live/ticket').expect(401);
  });

  it('[017-AC21] from a report about a post: that report and those about the account are closed', async () => {
    const post = await newPost(bobur);
    await report(anna, 'POST', post.id);
    await report(anna, 'USER', bobur.id);
    await decide((await list()).items[0].id, 'ban').expect(204);
    expect((await list()).items).toEqual([]);
  });

  it('[017-AC22] the right password tells about the ban, a wrong one does not', async () => {
    await ban();
    const right = await login().expect(403);
    expect(right.body.error.code).toBe('ACCOUNT_BANNED');
    expect(right.headers['set-cookie']).toBeUndefined();
    expect((await login('wrong-password').expect(401)).body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('[017-AC23] the list of banned people, and the way back', async () => {
    await ban();
    const { body } = await admin.get('/api/admin/banned').expect(200);
    expect(body).toEqual({ items: [{ id: bobur.id, username: 'bobur', fullName: 'Name bobur', avatarUrl: null }], nextCursor: null });
    await admin.delete(`/api/admin/banned/${bobur.id}`).expect(204);
    await admin.delete(`/api/admin/banned/${bobur.id}`).expect(204);
    expect((await admin.get('/api/admin/banned')).body.items).toEqual([]);
    await login().expect(200);
  });
});
