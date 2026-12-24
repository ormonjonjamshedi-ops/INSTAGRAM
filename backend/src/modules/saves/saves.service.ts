// The posts a person has saved. Only the person knows about them.
import { canViewPost } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';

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
