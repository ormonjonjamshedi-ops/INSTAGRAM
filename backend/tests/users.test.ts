import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, db, newUser, ORIGIN, PASSWORD, setAvatar, type TestUser } from './support/people.js';

let anna: TestUser;
let bobur: TestUser;

beforeEach(async () => {
  await db.user.deleteMany();
  anna = await newUser('anna');
  bobur = await newUser('bobur');
});

const profile = async (viewer: TestUser, username: string) => (await viewer.get(`/api/users/${username}`).expect(200)).body.profile;
const follow = (from: TestUser, to: TestUser, status: 'ACCEPTED' | 'PENDING') =>
  db.follow.create({ data: { followerId: from.id, targetId: to.id, status } });

describe('editing', () => {
  it('[003-AC7] saves every field and shows it at once', async () => {
    const changes = { fullName: 'Анна Нав', username: 'Anna.New', phone: '+992911111111', bio: 'Салом\r\nдунё', birthDate: '2000-02-29', phoneVisible: true };
    const saved = await anna.patch('/api/me', changes).expect(200);
    const expected = { ...changes, username: 'anna.new', bio: 'Салом\nдунё', id: anna.id, email: anna.email, avatarUrl: null, isAdmin: false };
    expect(saved.body.user).toEqual(expected);
    expect((await anna.get('/api/me')).body.user).toEqual(expected);
  });

  it('[003-AC7] one field changes only itself', async () => {
    const before = (await anna.get('/api/me')).body.user;
    await anna.patch('/api/me', { bio: 'new' }).expect(200);
    expect((await anna.get('/api/me')).body.user).toEqual({ ...before, bio: 'new' });
  });

  it.each([
    ['fullName', '  ', 'REQUIRED'],
    ['bio', 'a'.repeat(151), 'TOO_LONG'],
    ['bio', 'a\0b', 'INVALID'],
    ['birthDate', '2999-01-01', 'IN_FUTURE'],
    ['birthDate', '2001-02-29', 'INVALID'],
    ['birthDate', '0000-01-01', 'INVALID'],
    ['username', 'ab', 'INVALID'],
    ['username', 'Suggestions', 'NOT_ALLOWED'],
    ['phone', '901234567', 'INVALID'],
    ['phoneVisible', 'yes', 'INVALID'],
    ['email', 'new@example.com', 'INVALID'],
    ['role', 'ADMIN', 'INVALID'],
    ['isPrivate', true, 'INVALID'],
  ])('[003-AC8] [003-AC12] bad %s: nothing is saved', async (name, value, code) => {
    const before = await db.user.findUniqueOrThrow({ where: { id: anna.id } });
    const res = await anna.patch('/api/me', { ...(name === 'fullName' ? {} : { fullName: 'Changed' }), [name]: value });
    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({ code: 'VALIDATION_ERROR', fields: { [name]: code } });
    expect(await db.user.findUniqueOrThrow({ where: { id: anna.id } })).toEqual(before);
  });

  it('[003-AC8] 150 characters are allowed, a new line and an emoji count as one', async () => {
    await anna.patch('/api/me', { bio: '😀'.repeat(150) }).expect(200);
    await anna.patch('/api/me', { bio: '😀'.repeat(151) }).expect(400);
    await anna.patch('/api/me', { bio: `${'a'.repeat(74)}\r\n${'b'.repeat(75)}` }).expect(200);
  });

  it('[003-AC9] taken username and phone are both shown, my own are fine', async () => {
    const res = await anna.patch('/api/me', { username: 'BOBUR', phone: bobur.phone, bio: 'x' }).expect(409);
    expect(res.body.error.fields).toEqual({ username: 'USERNAME_TAKEN', phone: 'PHONE_TAKEN' });
    expect((await anna.get('/api/me')).body.user.bio).toBe('');
    await anna.patch('/api/me', { username: 'anna', phone: anna.phone }).expect(200);
  });

  it('[003-AC9] two people take one name at the same moment', async () => {
    const both = await Promise.all([anna, bobur].map((user) => user.patch('/api/me', { username: 'wanted' })));
    expect(both.map((res) => res.status).sort()).toEqual([200, 409]);
    expect(both.find((res) => res.status === 409)!.body.error.fields).toEqual({ username: 'USERNAME_TAKEN' });
  });

  it('[003-AC10] bio and birthday can be removed', async () => {
    await anna.patch('/api/me', { bio: 'text', birthDate: '2000-01-01' }).expect(200);
    const { body } = await anna.patch('/api/me', { bio: '', birthDate: null }).expect(200);
    expect(body.user).toMatchObject({ bio: '', birthDate: null });
  });

  it('[003-AC29] nobody can register as "suggestions"', async () => {
    const { password, email } = { password: PASSWORD, email: 'new@example.com' };
    const res = await request(app).post('/api/auth/register').set('Origin', ORIGIN)
      .send({ fullName: 'New', username: 'Suggestions', phone: '+992933333333', email, password });
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toEqual({ username: 'NOT_ALLOWED' });
  });
});

describe('profile', () => {
  it('[003-AC1] shows the real numbers, a waiting request does not count', async () => {
    const [sabo, dilshod] = [await newUser('sabo'), await newUser('dilshod')];
    await db.post.createMany({ data: [{ authorId: anna.id }, { authorId: anna.id }, { authorId: bobur.id }] });
    await follow(bobur, anna, 'ACCEPTED');
    await follow(sabo, anna, 'ACCEPTED');
    await follow(dilshod, anna, 'PENDING');
    await follow(anna, bobur, 'ACCEPTED');
    await follow(anna, sabo, 'PENDING');
    await anna.patch('/api/me', { bio: 'Салом' });
    const avatar = await setAvatar(anna);

    expect(await profile(bobur, 'anna')).toEqual({
      id: anna.id, username: 'anna', fullName: 'Name anna', bio: 'Салом', avatarUrl: `/api/media/${avatar}`, phone: null,
      counts: { posts: 2, followers: 2, following: 1 }, isMe: false, followState: 'following', isPrivate: false, isSeller: false, canViewContent: true, isBlocked: false,
    });
    expect((await profile(anna, 'anna')).isMe).toBe(true);
  });

  it('[006-AC2] [006-AC22] the profile knows my follow and my request', async () => {
    const state = async () => (await profile(bobur, 'anna')).followState;
    expect(await state()).toBe('none');
    await anna.put('/api/me/privacy', { isPrivate: true }).expect(200);
    await bobur.put(`/api/users/${anna.id}/follow`).expect(200);
    expect(await state()).toBe('requested');
    await anna.put('/api/me/privacy', { isPrivate: false }).expect(200);
    expect(await state()).toBe('none'); // the account is open now: the follow button is back
    await bobur.put(`/api/users/${anna.id}/follow`).expect(200);
    expect(await state()).toBe('following');
    expect((await profile(anna, 'anna')).followState).toBe('none');
  });

  it('[003-AC2] capital letters in the link do not matter', async () => {
    expect((await profile(bobur, 'ANNA')).id).toBe(anna.id);
  });

  it('[003-AC3] an unknown name gives 404, a guest gets 401', async () => {
    for (const name of ['nobody', 'a', '%00abc']) await anna.get(`/api/users/${name}`).expect(404);
    await request(app).get('/api/users/anna').expect(401);
  });

  it('[003-AC11] after a new name the old link is empty and the old name is free', async () => {
    await anna.patch('/api/me', { username: 'anna.new' }).expect(200);
    await bobur.get('/api/users/anna').expect(404);
    expect((await profile(bobur, 'anna.new')).id).toBe(anna.id);
    await bobur.patch('/api/me', { username: 'anna' }).expect(200);
  });

  it('[003-AC13] the phone is hidden until the owner shows it', async () => {
    expect((await anna.get('/api/me')).body.user.phoneVisible).toBe(false);
    const hidden = await profile(bobur, 'anna');
    expect(hidden.phone).toBeNull();
    expect(JSON.stringify(hidden)).not.toContain(anna.phone);
  });

  it('[003-AC14] a shown phone: open account for all, private one for the owner and followers', async () => {
    await anna.patch('/api/me', { phoneVisible: true }).expect(200);
    expect((await profile(bobur, 'anna')).phone).toBe(anna.phone);

    await db.user.update({ where: { id: anna.id }, data: { isPrivate: true } });
    expect(await profile(bobur, 'anna')).toMatchObject({ phone: null, canViewContent: false, isPrivate: true, fullName: 'Name anna' });
    expect((await profile(anna, 'anna')).phone).toBe(anna.phone);

    await follow(bobur, anna, 'PENDING');
    expect((await profile(bobur, 'anna')).phone).toBeNull();
    await db.follow.updateMany({ data: { status: 'ACCEPTED' } });
    expect((await profile(bobur, 'anna')).phone).toBe(anna.phone);
    // Anna does not follow Bobur: the other direction gives nothing.
    await bobur.patch('/api/me', { phoneVisible: true });
    await db.user.update({ where: { id: bobur.id }, data: { isPrivate: true } });
    expect((await profile(anna, 'bobur')).phone).toBeNull();
  });

  it('[003-AC15] email, birthday and hash never leave the server', async () => {
    await anna.patch('/api/me', { birthDate: '2000-01-01' });
    const seen = await profile(bobur, 'anna');
    expect(Object.keys(seen).sort()).toEqual(
      ['avatarUrl', 'bio', 'canViewContent', 'counts', 'followState', 'fullName', 'id', 'isBlocked', 'isMe', 'isPrivate', 'isSeller', 'phone', 'username']);
  });
});

describe('deleting the account', () => {
  /** Anna and Bobur touch each other everywhere. */
  async function fillEverything() {
    await setAvatar(anna);
    const [annaPost, boburPost] = await Promise.all([anna, bobur].map((user) => db.post.create({ data: { authorId: user.id } })));
    const annaComment = await db.comment.create({ data: { postId: boburPost!.id, authorId: anna.id, text: 'hi' } });
    const boburComment = await db.comment.create({ data: { postId: boburPost!.id, authorId: bobur.id, text: 'mine' } });
    await db.comment.create({ data: { postId: boburPost!.id, authorId: bobur.id, parentId: annaComment.id, text: 'reply' } });
    await db.commentLike.createMany({ data: [{ userId: anna.id, commentId: boburComment.id }, { userId: bobur.id, commentId: annaComment.id }] });
    for (const [user, post] of [[anna, boburPost], [bobur, annaPost]] as const) {
      const row = { userId: user.id, postId: post!.id };
      await db.postLike.create({ data: row });
      await db.savedPost.create({ data: row });
      await db.repost.create({ data: row });
    }
    await follow(anna, bobur, 'ACCEPTED');
    await follow(bobur, anna, 'ACCEPTED');
  }
  const countAll = async () => ({
    users: await db.user.count(), sessions: await db.session.count(), media: await db.media.count(), blobs: await db.mediaBlob.count(),
    posts: await db.post.count(), comments: await db.comment.count(), postLikes: await db.postLike.count(), commentLikes: await db.commentLike.count(),
    saved: await db.savedPost.count(), reposts: await db.repost.count(), follows: await db.follow.count(),
  });

  it('[003-AC24] the right password removes everything of the user and nothing else', async () => {
    await fillEverything();
    const res = await anna.delete('/api/me', { password: PASSWORD }).expect(204);
    expect(res.headers['set-cookie']?.[0]).toMatch(/^session=;/);
    expect(await countAll()).toEqual({
      users: 1, sessions: 1, media: 0, blobs: 0, posts: 1, comments: 1, postLikes: 0, commentLikes: 0, saved: 0, reposts: 0, follows: 0,
    });
    await anna.get('/api/me').expect(401);
    await bobur.get('/api/me').expect(200);
    await bobur.get('/api/users/anna').expect(404);
  });

  it('[003-AC25] a wrong password removes nothing and does not lock the login', async () => {
    await fillEverything();
    const before = await countAll();
    for (let i = 0; i < 6; i += 1) {
      const res = await anna.delete('/api/me', { password: 'wrong' }).expect(400);
      expect(res.body.error.fields).toEqual({ password: 'WRONG_PASSWORD' });
    }
    expect((await anna.delete('/api/me', {}).expect(400)).body.error.fields).toEqual({ password: 'REQUIRED' });
    expect(await countAll()).toEqual(before);
    await anna.post('/api/auth/login', { email: anna.email, password: PASSWORD }).expect(200);
  });
});
