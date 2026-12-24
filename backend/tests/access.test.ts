// Проверяем core/access: кто видит аккаунт и пост.
import { beforeEach, describe, expect, it } from 'vitest';
import { canViewContent, canViewPost } from '../src/core/access.js';
import { prisma } from '../src/core/prisma.js';

const db = prisma();
let phone = 0;

async function person(username: string, isPrivate = false): Promise<string> {
  phone += 1;
  const user = await db.user.create({
    data: {
      fullName: username,
      username,
      email: `${username}@example.com`,
      phone: `+99290${String(phone).padStart(7, '0')}`,
      passwordHash: 'not-a-real-hash',
      isPrivate,
    },
  });
  return user.id;
}
const follow = (followerId: string, targetId: string, status: 'PENDING' | 'ACCEPTED') =>
  db.follow.create({ data: { followerId, targetId, status } });

beforeEach(async () => {
  await db.user.deleteMany();
});

describe('core/access', () => {
  it('[006-AC19] who may see the content', async () => {
    const open = await person('open');
    const closed = await person('closed', true);
    const stranger = await person('stranger');
    const waiting = await person('waiting');
    const follower = await person('follower');
    await follow(waiting, closed, 'PENDING');
    await follow(follower, closed, 'ACCEPTED');

    expect(await canViewContent(db, stranger, open)).toBe(true);
    expect(await canViewContent(db, closed, closed)).toBe(true);
    expect(await canViewContent(db, follower, closed)).toBe(true);
    expect(await canViewContent(db, stranger, closed)).toBe(false);
    expect(await canViewContent(db, waiting, closed)).toBe(false);
    expect(await canViewContent(db, stranger, 'nobody')).toBe(false);
  });

  it('[006-AC19] the follow works in one direction only', async () => {
    const closed = await person('closed', true);
    const stranger = await person('stranger');
    // Закрытый аккаунт сам подписан на чужого. Чужому это прав не даёт.
    await follow(closed, stranger, 'ACCEPTED');
    expect(await canViewContent(db, stranger, closed)).toBe(false);
  });

  it('[006-AC20] a post follows its author, a missing post is hidden', async () => {
    const open = await person('open');
    const closed = await person('closed', true);
    const stranger = await person('stranger');
    const follower = await person('follower');
    await follow(follower, closed, 'ACCEPTED');
    const openPost = await db.post.create({ data: { authorId: open } });
    const closedPost = await db.post.create({ data: { authorId: closed } });

    expect(await canViewPost(db, stranger, openPost.id)).toBe(true);
    expect(await canViewPost(db, closed, closedPost.id)).toBe(true);
    expect(await canViewPost(db, follower, closedPost.id)).toBe(true);
    expect(await canViewPost(db, stranger, closedPost.id)).toBe(false);
    expect(await canViewPost(db, stranger, 'no-such-post')).toBe(false);
  });
});
