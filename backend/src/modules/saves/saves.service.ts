// The posts a person has saved. Only the person knows about them.
import { canViewPost, visiblePosts } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { makeCursor, type Page } from '../../core/page.js';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';
import { toPostViews } from '../posts/posts.service.js';

/** Saves a post that I may see. A post that is saved already keeps its first date. */
export async function savePost(db: PrismaClient, myId: string, postId: string): Promise<void> {
  if (!(await canViewPost(db, myId, postId))) throw new AppError(404, 'NOT_FOUND');
  try {
    // skipDuplicates: two presses at the same moment make one row.
    await db.savedPost.createMany({ data: { userId: myId, postId }, skipDuplicates: true });
  } catch (error) {
    // P2003: the author has deleted the post after our check.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') throw new AppError(404, 'NOT_FOUND');
    throw error;
  }
}

/** Removes the post from my list. It does not check rights: I may always remove my own save. */
export async function unsavePost(db: PrismaClient, myId: string, postId: string): Promise<void> {
  await db.savedPost.deleteMany({ where: { userId: myId, postId } });
}

/** The posts I have saved and may still see. The last saved one is first. */
export async function listSaved(db: PrismaClient, myId: string, { limit, after }: Page) {
  const rows = await db.savedPost.findMany({
    where: {
      userId: myId,
      post: visiblePosts(myId), // the database skips hidden posts, so a part is always full
      ...(after && { OR: [{ createdAt: { lt: after.date } }, { createdAt: after.date, postId: { lt: after.id } }] }),
    },
    orderBy: [{ createdAt: 'desc' }, { postId: 'desc' }],
    take: limit + 1, // one more row shows that there is a next part
    select: { postId: true, createdAt: true },
  });

  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  return {
    items: await toPostViews(db, myId, shown.map((row) => row.postId)),
    nextCursor: rows.length > limit && last ? makeCursor({ date: last.createdAt, id: last.postId }) : null,
  };
}
