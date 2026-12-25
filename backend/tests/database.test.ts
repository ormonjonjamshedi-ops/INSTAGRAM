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

  it('[013-AC38] a message keeps its file, and takes it away when it is deleted', async () => {
    const people = await Promise.all(['c', 'd'].map((name, i) => db.user.create({
      data: { fullName: name, username: name, email: `${name}@x.tj`, phone: `+99200000001${i}`, passwordHash: 'h' },
    })));
    const [first, second] = people.map((user) => user.id) as [string, string];
    const talk = await db.conversation.create({
      data: { pairKey: 'c:d', members: { create: [{ userId: first }, { userId: second }] } },
      include: { members: true },
    });
    expect(talk.members).toMatchObject([{ state: 'REQUEST', wasWritten: false }, { state: 'REQUEST', wasWritten: false }]);

    const message = await db.message.create({
      data: {
        conversationId: talk.id, senderId: first, kind: 'FILE',
        file: { create: { ownerId: first, kind: 'AUDIO', mimeType: 'audio/webm', sizeBytes: 1, width: 0, height: 0, durationSec: 2 } },
      },
      include: { file: true },
    });
    const next = await db.message.create({ data: { conversationId: talk.id, senderId: second, kind: 'TEXT', text: 'hi' } });
    expect(next.number).toBeGreaterThan(message.number);

    await db.message.delete({ where: { id: message.id } });
    expect(await db.media.count({ where: { id: message.file!.id } })).toBe(0);
  });

  it('[013-AC1] two people cannot have two conversations', async () => {
    await db.conversation.create({ data: { pairKey: 'x:y' } });
    await expect(db.conversation.create({ data: { pairKey: 'x:y' } })).rejects.toMatchObject({ code: 'P2002' });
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
