import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { afterAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '../src/generated/prisma/client.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const tsx = createRequire(import.meta.url).resolve('tsx/cli');
const prepare = (url: string) =>
  spawnSync(process.execPath, [tsx, 'src/prepare-db.ts'], {
    cwd: root,
    env: { ...process.env, DATABASE_URL: url },
    encoding: 'utf8',
  });

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
afterAll(() => db.$disconnect());

describe('database', () => {
  it('[001-AC25] every wave 1 object is stored and read back', async () => {
    const user = await db.user.create({
      data: { fullName: 'A', username: 'a', email: 'a@x.tj', phone: '+992000000001', passwordHash: 'h' },
    });
    const other = await db.user.create({
      data: { fullName: 'B', username: 'b', email: 'b@x.tj', phone: '+992000000002', passwordHash: 'h' },
    });
    await db.session.create({ data: { tokenHash: 't', userId: user.id, expiresAt: new Date() } });
    await db.follow.create({ data: { followerId: other.id, targetId: user.id, status: 'PENDING' } });
    const post = await db.post.create({ data: { authorId: user.id, caption: 'c #tag' } });
    await db.media.create({
      data: {
        ownerId: user.id, postId: post.id, kind: 'IMAGE', mimeType: 'image/webp',
        sizeBytes: 1, width: 1, height: 1, blob: { create: { data: new Uint8Array([7]) } },
      },
    });
    const tag = await db.hashtag.create({ data: { name: 'tag' } });
    await db.postHashtag.create({ data: { postId: post.id, hashtagId: tag.id } });
    const comment = await db.comment.create({ data: { postId: post.id, authorId: other.id, text: 'x' } });
    await db.comment.create({ data: { postId: post.id, authorId: user.id, text: 'y', parentId: comment.id } });
    await db.postLike.create({ data: { userId: other.id, postId: post.id } });
    await db.commentLike.create({ data: { userId: user.id, commentId: comment.id } });
    await db.savedPost.create({ data: { userId: other.id, postId: post.id } });
    await db.repost.create({ data: { userId: other.id, postId: post.id } });

    const read = await db.post.findUniqueOrThrow({
      where: { id: post.id },
      include: {
        media: { include: { blob: true } }, hashtags: true, likes: true, saves: true, reposts: true,
        comments: { include: { likes: true } },
      },
    });
    expect(read.media[0]?.blob?.data).toEqual(new Uint8Array([7]));
    expect([read.hashtags, read.likes, read.saves, read.reposts, read.comments].map((l) => l.length)).toEqual([1, 1, 1, 1, 2]);
    expect(await db.user.findUniqueOrThrow({ where: { id: user.id }, include: { sessions: true, followers: true } }))
      .toMatchObject({ isPrivate: false, phoneVisible: false, role: 'USER', bannedAt: null, sessions: [{}], followers: [{}] });
  });

  it('[001-AC36] preparing a database with data keeps the rows', async () => {
    await db.hashtag.create({ data: { name: 'kept' } });
    const result = prepare(process.env.DATABASE_URL ?? '');
    expect(result.status).toBe(0);
    expect(await db.hashtag.count({ where: { name: 'kept' } })).toBe(1);
  });

  it('[001-AC26] failed preparation exits non-zero with the reason and no address, name or password', () => {
    const result = prepare('postgresql://secretuser:secretpw@127.0.0.1:1/secretdb');
    const output = result.stdout + result.stderr;
    expect(result.status).not.toBe(0);
    expect(output).toContain("Can't reach database server");
    for (const secret of ['secretuser', 'secretpw', 'secretdb', '127.0.0.1', 'postgresql://']) {
      expect(output).not.toContain(secret);
    }
  });
});
