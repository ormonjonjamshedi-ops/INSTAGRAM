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
      data: { fullName: name, username: name, email: `${name}@x.tj`, phone: `+99200000009${i}`, passwordHash: 'h' },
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

  describe('stories', () => {
    const newUser = (username: string, phone: string) => db.user.create({
      data: { fullName: username, username, email: `${username}@x.tj`, phone, passwordHash: 'h' },
    });
    const newFile = (ownerId: string) => db.media.create({
      data: {
        ownerId, kind: 'IMAGE', mimeType: 'image/webp', sizeBytes: 1, width: 1, height: 1,
        blob: { create: { data: new Uint8Array([7]) } },
      },
    });

    it('[012-AC4] one file cannot become two stories', async () => {
      const author = await newUser('story_one', '+992000000011');
      const file = await newFile(author.id);
      await db.story.create({ data: { authorId: author.id, mediaId: file.id } });
      await expect(db.story.create({ data: { authorId: author.id, mediaId: file.id } })).rejects.toMatchObject({ code: 'P2002' });
    });

    it('[012-AC18] with the file go its story and the views, the people stay', async () => {
      const author = await newUser('story_two', '+992000000012');
      const viewer = await newUser('story_two_viewer', '+992000000013');
      const file = await newFile(author.id);
      const other = await newFile(author.id);
      const story = await db.story.create({ data: { authorId: author.id, mediaId: file.id } });
      const kept = await db.story.create({ data: { authorId: author.id, mediaId: other.id } });
      await db.storyView.create({ data: { storyId: story.id, userId: viewer.id } });

      await db.media.delete({ where: { id: file.id } });

      expect(await db.mediaBlob.count({ where: { mediaId: file.id } })).toBe(0);
      expect(await db.storyView.count({ where: { storyId: story.id } })).toBe(0);
      expect(await db.story.findMany({ where: { authorId: author.id }, select: { id: true } })).toEqual([{ id: kept.id }]);
      expect(await db.user.count({ where: { id: { in: [author.id, viewer.id] } } })).toBe(2);
    });

    it('[012-AC20] with the account go its stories, files and views', async () => {
      const author = await newUser('story_three', '+992000000014');
      const viewer = await newUser('story_three_viewer', '+992000000015');
      const [mine, theirs] = [await newFile(author.id), await newFile(viewer.id)];
      const myStory = await db.story.create({ data: { authorId: author.id, mediaId: mine.id } });
      const theirStory = await db.story.create({ data: { authorId: viewer.id, mediaId: theirs.id } });
      await db.storyView.create({ data: { storyId: myStory.id, userId: viewer.id } });
      await db.storyView.create({ data: { storyId: theirStory.id, userId: author.id } });

      await db.user.delete({ where: { id: author.id } });

      expect(await db.media.count({ where: { id: mine.id } })).toBe(0);
      expect(await db.story.count({ where: { id: { in: [myStory.id, theirStory.id] } } })).toBe(1);
      expect(await db.storyView.count({ where: { storyId: { in: [myStory.id, theirStory.id] } } })).toBe(0);
    });
  });

  describe('blocks and reports', () => {
    const newUser = (username: string, phone: string) =>
      db.user.create({ data: { fullName: username, username, email: `${username}@x.tj`, phone, passwordHash: 'h' } });

    it('[017-AC12] one person blocks another only once, and the block goes with the account', async () => {
      const [a, b] = [await newUser('block_a', '+992000000021'), await newUser('block_b', '+992000000022')];
      const data = { blockerId: a.id, blockedId: b.id };
      await db.block.create({ data });
      await expect(db.block.create({ data })).rejects.toMatchObject({ code: 'P2002' });
      await db.user.delete({ where: { id: b.id } });
      expect(await db.block.count({ where: { blockerId: a.id } })).toBe(0);
    });

    it('[017-AC15] a report is new at first, and it stays when its post or its reporter is gone', async () => {
      const [a, b] = [await newUser('report_a', '+992000000023'), await newUser('report_b', '+992000000024')];
      const post = await db.post.create({ data: { authorId: b.id } });
      const { id, status } = await db.report.create({
        data: { kind: 'POST', reason: 'SPAM', reporterId: a.id, accusedId: b.id, postId: post.id },
      });
      expect(status).toBe('NEW');
      await db.post.delete({ where: { id: post.id } });
      await db.user.delete({ where: { id: a.id } });
      expect(await db.report.findUnique({ where: { id } })).toMatchObject({ postId: null, reporterId: null, accusedId: b.id });
      await db.user.delete({ where: { id: b.id } });
      expect(await db.report.count({ where: { id } })).toBe(0);
    });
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
