// The demo people and posts: what is made, what stays untouched, and the password.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { people, posts } from '../src/demo/demo-content.js';
import { demoId, fillDemo, mp4Size, webpSize } from '../src/demo/fill-demo.js';
import { startDemo } from '../src/demo/start-demo.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { app, db, newUser, ORIGIN } from './support/people.js';

const DEMO = 'demo-secret-22';
const DAY = 24 * 60 * 60 * 1000;
const folder = fileURLToPath(new URL('../demo/', import.meta.url));
const photos = readdirSync(folder).filter((name) => name.endsWith('.webp'));
const videos = readdirSync(folder).filter((name) => name.endsWith('.mp4'));

const login = (username: string, password: string) =>
  request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ email: `${username}@lahza.example`, password });

/** Everything in the tables, without the files. Equal results mean that nothing changed. */
const everything = async () => ({
  users: await db.user.findMany({ orderBy: { id: 'asc' } }),
  follows: await db.follow.findMany({ orderBy: [{ followerId: 'asc' }, { targetId: 'asc' }] }),
  posts: await db.post.findMany({ orderBy: { id: 'asc' }, include: { hashtags: { orderBy: { hashtagId: 'asc' } } } }),
  media: await db.media.findMany({ orderBy: { id: 'asc' } }),
  files: await db.mediaBlob.count(),
  comments: await db.comment.findMany({ orderBy: { id: 'asc' } }),
  postLikes: await db.postLike.findMany({ orderBy: [{ postId: 'asc' }, { userId: 'asc' }] }),
  commentLikes: await db.commentLike.findMany({ orderBy: [{ commentId: 'asc' }, { userId: 'asc' }] }),
  saves: await db.savedPost.findMany({ orderBy: [{ postId: 'asc' }, { userId: 'asc' }] }),
  reposts: await db.repost.findMany({ orderBy: { id: 'asc' } }),
});

beforeEach(async () => {
  await db.user.deleteMany();
  await db.hashtag.deleteMany();
});
afterEach(() => vi.restoreAllMocks());

describe('the photos', () => {
  it('[022-AC12] every photo has its source, and every photo is used', () => {
    const list = readFileSync(`${folder}SOURCES.md`, 'utf8');
    for (const name of photos) {
      expect(list).toMatch(new RegExp(`\\| ${name.replace('.', '\\.')} \\| [^|]+ \\| https://unsplash\\.com/photos/`));
    }
    const used = [...people.map((one) => `face-${one.username.split('.')[0]}`), ...posts.flatMap((post) => post.photos)];
    expect(used.map((name) => `${name}.webp`).sort()).toEqual([...photos].sort());
  });

  it('[022-AC15] every video has its source, and every video is used', () => {
    const list = readFileSync(`${folder}SOURCES.md`, 'utf8');
    for (const name of videos) {
      const from = new RegExp(`\\| ${name.replace('.', '\\.')} \\| ([^|]+) \\|`).exec(list)?.[1]?.trim().split(', ') ?? [];
      expect(from.length).toBeGreaterThan(0);
      for (const photo of from) expect(photos).toContain(photo);
    }
    expect(posts.flatMap((post) => (post.video ? [`${post.video}.mp4`] : [])).sort()).toEqual([...videos].sort());
  });

  it('[022-AC13] [022-AC15] the files are small', () => {
    let total = 0;
    for (const name of photos) {
      const { size } = statSync(folder + name);
      const { width, height } = webpSize(readFileSync(folder + name));
      expect(Math.max(width, height)).toBeLessThanOrEqual(1440);
      expect(size).toBeLessThanOrEqual(3 * 1024 * 1024);
      total += size;
    }
    for (const name of videos) {
      const { width, height, durationSec } = mp4Size(readFileSync(folder + name));
      expect([width, height]).toEqual([720, 1280]);
      expect(durationSec).toBeGreaterThan(5);
      expect(durationSec).toBeLessThan(10);
      total += statSync(folder + name).size;
    }
    expect(total).toBeLessThanOrEqual(10 * 1024 * 1024);
  });
});

describe('what the command makes', () => {
  it('[022-AC1] twelve people with a photo and a bio, one is private', async () => {
    await fillDemo(db, DEMO);
    const users = await db.user.findMany({ include: { avatar: { include: { blob: true } } } });
    expect(users).toHaveLength(12);
    expect(users.filter((user) => user.isPrivate)).toHaveLength(1);
    for (const user of users) {
      expect(user.fullName).not.toBe('');
      expect(user.bio).not.toBe('');
      expect(user.avatar?.blob?.data.length).toBeGreaterThan(1000);
      expect(user).toMatchObject({ role: 'USER', phoneVisible: false });
      expect(user.email).toMatch(/\.example$/);
      expect(user.phone).toMatch(/^\+999\d+$/);
    }
  });

  it('[022-AC2] 46 posts of the last 30 days', async () => {
    const now = new Date();
    await fillDemo(db, DEMO, now);
    const all = await db.post.findMany({ include: { media: { include: { blob: true } }, hashtags: true } });
    expect(all).toHaveLength(46);
    for (const post of all) {
      expect(post.caption).not.toBe('');
      expect(post.hashtags.length).toBeGreaterThan(0);
      expect(post.media.length).toBeGreaterThan(0);
      for (const file of post.media) expect(file.blob?.data.length).toBe(file.sizeBytes);
      expect(post.createdAt.getTime()).toBeLessThanOrEqual(now.getTime());
      expect(post.createdAt.getTime()).toBeGreaterThan(now.getTime() - 30 * DAY);
    }
    for (const person of await db.user.findMany()) {
      expect(all.filter((post) => post.authorId === person.id).length).toBeGreaterThanOrEqual(2);
    }
    expect(all.filter((post) => post.media.length > 1).length).toBeGreaterThanOrEqual(4);
  });

  it('[022-AC3] follows, a request, likes, comments, saves and reposts', async () => {
    await fillDemo(db, DEMO);
    expect(await db.follow.count({ where: { status: 'ACCEPTED' } })).toBeGreaterThan(20);
    expect(await db.follow.count({ where: { status: 'PENDING', target: { isPrivate: true } } })).toBeGreaterThanOrEqual(1);
    expect(await db.comment.count({ where: { parentId: { not: null } } })).toBeGreaterThan(0);
    expect(await db.commentLike.count()).toBeGreaterThan(0);
    expect(await db.savedPost.count()).toBeGreaterThan(0);
    expect(await db.repost.count()).toBeGreaterThan(0);
    const open = await db.post.findMany({ where: { author: { isPrivate: false } }, include: { _count: { select: { likes: true, comments: true } } } });
    for (const post of open) {
      expect(post._count.likes).toBeGreaterThanOrEqual(2);
      expect(post._count.comments).toBeGreaterThanOrEqual(1);
    }
    // Nothing from the file was lost on the way.
    const written = posts.flatMap((post) => post.comments).reduce((sum, comment) => sum + 1 + (comment.replies?.length ?? 0), 0);
    expect(await db.comment.count()).toBe(written);
  });

  it('[022-AC4] the data keeps the rules of the site', async () => {
    const now = new Date();
    await fillDemo(db, DEMO, now);
    const reposts = await db.repost.findMany({ include: { post: { include: { author: true } } } });
    for (const repost of reposts) {
      expect(repost.post.author.isPrivate).toBe(false);
      expect(repost.userId).not.toBe(repost.post.authorId);
    }

    const closed = await db.user.findFirstOrThrow({ where: { isPrivate: true } });
    const followers = await db.follow.findMany({ where: { targetId: closed.id, status: 'ACCEPTED' } });
    const inside = [closed.id, ...followers.map((row) => row.followerId)];
    const where = { post: { authorId: closed.id } };
    const seen = [
      ...(await db.postLike.findMany({ where })).map((row) => row.userId),
      ...(await db.comment.findMany({ where })).map((row) => row.authorId),
      ...(await db.savedPost.findMany({ where })).map((row) => row.userId),
      ...(await db.commentLike.findMany({ where: { comment: where } })).map((row) => row.userId),
    ];
    expect(seen.length).toBeGreaterThan(0);
    for (const id of seen) expect(inside).toContain(id);

    for (const comment of await db.comment.findMany({ include: { post: true, parent: true } })) {
      const time = comment.createdAt.getTime();
      expect(time).toBeGreaterThan(comment.post.createdAt.getTime());
      expect(time).toBeLessThanOrEqual(now.getTime());
      if (comment.parent) {
        expect(time).toBeGreaterThan(comment.parent.createdAt.getTime());
        expect(comment.parent.parentId).toBeNull();
        expect(comment.parent.postId).toBe(comment.postId);
      }
      expect(comment.text.length).toBeLessThanOrEqual(500);
    }
    for (const post of posts) expect(post.caption.length).toBeLessThanOrEqual(500);
    for (const person of people) expect(person.bio.length).toBeLessThanOrEqual(150);
  });

  it('[022-AC15] ten videos are reels, and a new person can see and play them', async () => {
    await fillDemo(db, DEMO);
    const { cookie } = await newUser('guest');
    const { body } = await request(app).get('/api/reels?limit=10').set('Cookie', cookie).expect(200);
    expect(body.items).toHaveLength(10);
    expect(new Set(body.items.map(({ post }: { post: { author: { username: string } } }) => post.author.username)).size).toBe(10);
    const [file] = body.items[0].post.media;
    const part = await request(app).get(`/api/media/${file.id}`).set('Cookie', cookie).set('Range', 'bytes=0-99').expect(206);
    expect(part.headers['content-type']).toContain('video/mp4');
  });

  it('[022-AC10] a demo person can log in', async () => {
    await fillDemo(db, DEMO);
    await login('zarina.safar', DEMO).expect(200);
    await login('zarina.safar', 'wrong-password').expect(401);
    // After the setting was changed, only the new password works.
    await fillDemo(db, 'another-secret');
    await login('zarina.safar', 'another-secret').expect(200);
    await login('zarina.safar', DEMO).expect(401);
  });
});

describe('a second run and other people', () => {
  it('[022-AC5] a second run and two runs at once double nothing', async () => {
    await Promise.all([fillDemo(db, DEMO), fillDemo(db, DEMO)]);
    const before = await everything();
    expect(before.posts).toHaveLength(46);
    await fillDemo(db, DEMO, new Date(Date.now() + DAY));
    expect(await everything()).toEqual(before);
  });

  it('[022-AC5] deleted things come back, also when a photo stayed without its post', async () => {
    await fillDemo(db, DEMO);
    const before = await everything();
    await db.media.update({ where: { id: demoId('photo:peaks:1') }, data: { postId: null } });
    await db.post.delete({ where: { id: demoId('post:peaks') } });
    await db.comment.delete({ where: { id: demoId('comment:tea:0') } });
    await db.user.delete({ where: { id: demoId('person:somon.shahr') } });
    await fillDemo(db, DEMO);
    const after = await everything();
    for (const table of Object.keys(before) as (keyof typeof before)[]) {
      const size = (rows: unknown) => (Array.isArray(rows) ? rows.length : rows);
      expect([table, size(after[table])]).toEqual([table, size(before[table])]);
    }
  });

  it('[022-AC5] an account closed by hand gets no new reposts and no strangers', async () => {
    await fillDemo(db, DEMO);
    const id = demoId('person:rustam.kuh');
    await db.user.update({ where: { id }, data: { isPrivate: true } });
    await db.post.deleteMany({ where: { authorId: id } });
    await fillDemo(db, DEMO);
    expect(await db.post.count({ where: { authorId: id } })).toBe(4);
    expect(await db.repost.count({ where: { post: { authorId: id } } })).toBe(0);
    const followers = await db.follow.findMany({ where: { targetId: id, status: 'ACCEPTED' } });
    for (const like of await db.postLike.findMany({ where: { post: { authorId: id } } })) {
      expect(followers.map((row) => row.followerId)).toContain(like.userId);
    }
  });

  it('[022-AC6] real people and their likes stay as they were', async () => {
    const real = await newUser('real');
    const own = await db.post.create({ data: { authorId: real.id, caption: 'mine' } });
    await fillDemo(db, DEMO);
    const postId = demoId('post:islands');
    await db.postLike.create({ data: { userId: real.id, postId } });
    await db.comment.create({ data: { authorId: real.id, postId, text: 'hello' } });
    await db.follow.create({ data: { followerId: real.id, targetId: demoId('person:zarina.safar'), status: 'ACCEPTED' } });
    const read = () => db.user.findUniqueOrThrow({
      where: { id: real.id },
      include: { posts: true, postLikes: true, comments: true, following: true, followers: true, savedPosts: true, reposts: true, sessions: true },
    });
    const before = await read();
    expect(before.posts.map((post) => post.id)).toEqual([own.id]);
    expect(before.followers).toEqual([]);

    await fillDemo(db, 'another-secret');
    expect(await read()).toEqual(before);
    expect(await db.postLike.count({ where: { postId: own.id } })).toBe(0);
  });

  it('[022-AC7] a taken username, email or phone stops everything', async () => {
    const real = await newUser('real');
    const taken = [{ username: 'daler.musiqi' }, { email: 'daler.musiqi@lahza.example' }, { phone: '+999000000008' }];
    for (const data of taken) {
      await db.user.update({ where: { id: real.id }, data: { username: 'real', email: real.email, phone: real.phone, ...data } });
      const before = await everything();
      await expect(fillDemo(db, DEMO)).rejects.toThrow('This username belongs to a real person: daler.musiqi');
      expect(await everything()).toEqual(before);
    }
  });

  it('[022-AC8] an error in the middle leaves nothing', async () => {
    // Reposts are written last, so everything else is already in the transaction.
    const broken = db.$extends({ query: { repost: { createMany: () => Promise.reject(new Error('broken')) } } });
    await expect(fillDemo(broken as unknown as PrismaClient, DEMO)).rejects.toThrow('broken');
    expect([await db.user.count(), await db.post.count(), await db.media.count(), await db.hashtag.count()]).toEqual([0, 0, 0, 0]);
  });
});

describe('the password and the start of the server', () => {
  it('[022-AC9] no or a short password: refused, the password is not shown', async () => {
    const shown = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await startDemo(db, undefined)).toBe(false);
    expect(await startDemo(db, 'kurta7')).toBe(false);
    expect(shown.mock.calls).toEqual([['Missing setting: DEMO_PASSWORD'], ['Invalid setting: DEMO_PASSWORD is too short']]);
    expect(await db.user.count()).toBe(0);
  });

  it('[022-AC9] an unexpected error is shown without its text', async () => {
    const shown = vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = db.$extends({ query: { repost: { createMany: () => Promise.reject(new Error(`query with ${DEMO}`)) } } });
    expect(await startDemo(broken as unknown as PrismaClient, DEMO)).toBe(false);
    expect(shown.mock.calls).toEqual([['Demo data was not added: Error']]);
  });

  /** Runs a real program until it prints the wanted text or stops. */
  async function run(file: string, password: string, until: string) {
    const program = spawn(process.execPath, ['--import', 'tsx', file], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      env: { ...process.env, PORT: '3922', DEMO_PASSWORD: password },
      timeout: 25000,
    });
    let output = '';
    const closed = once(program, 'close');
    const printed = new Promise<void>((resolve) => {
      for (const stream of [program.stdout, program.stderr]) {
        stream.on('data', (text) => {
          output += text;
          if (output.includes(until)) resolve();
        });
      }
    });
    await Promise.race([printed, closed]);
    return { output: () => output, closed, stop: () => program.kill() };
  }

  it('[022-AC9] the command ends with an error without the setting', async () => {
    const command = await run('src/demo/run-demo.ts', '', 'DEMO_PASSWORD');
    expect((await command.closed)[0]).toBe(1);
    expect(command.output().trim()).toBe('Missing setting: DEMO_PASSWORD');
  });

  it('[022-AC1] the command fills the database and ends', async () => {
    const command = await run('src/demo/run-demo.ts', DEMO, 'ready');
    expect((await command.closed)[0]).toBe(0);
    expect(command.output().trim()).toBe('Demo data is ready: 12 people, 46 posts');
    expect(await db.user.count()).toBe(12);
  });

  it('[022-AC11] the server fills the data at the start', async () => {
    const server = await run('src/server.ts', DEMO, 'Demo data is ready');
    try {
      expect((await fetch('http://127.0.0.1:3922/api/health')).status).toBe(200);
      expect(await db.post.count()).toBe(46);
      expect(server.output()).not.toContain(DEMO);
    } finally {
      server.stop();
      await server.closed;
    }
  });

  it.each([['kurta7', 'DEMO_PASSWORD is too short'], ['', 'API listening']])('[022-AC11] the server works without the demo data', async (password, text) => {
    const server = await run('src/server.ts', password, text);
    try {
      expect((await fetch('http://127.0.0.1:3922/api/health')).status).toBe(200);
      expect(server.output()).not.toContain('kurta7');
      expect(await db.user.count()).toBe(0);
    } finally {
      server.stop();
      await server.closed;
    }
  });
});
