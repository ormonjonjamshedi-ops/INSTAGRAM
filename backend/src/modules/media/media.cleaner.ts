// Removes the files that nobody uses: they were uploaded, but no post, message, comment, avatar, story or group took them.
import type { PrismaClient } from '../../generated/prisma/client.js';

const HOUR = 60 * 60 * 1000;
const MAX_AGE = 24 * HOUR;

/** Returns how many files were removed. */
export async function removeForgottenFiles(db: PrismaClient, now = new Date()): Promise<number> {
  const isForgotten = {
    postId: null, messageId: null, commentId: null, avatarOf: null, groupPhotoOf: null, story: null,
    createdAt: { lt: new Date(now.getTime() - MAX_AGE) },
  };
  return db.$transaction(async (tx) => {
    const files = await tx.media.findMany({ where: isForgotten, select: { id: true } });
    // Somebody may be taking a file for an avatar or a story at this moment. We lock only the free files, then check again.
    const free = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Media" WHERE "id" = ANY(${files.map((file) => file.id)}) FOR UPDATE SKIP LOCKED`;
    const { count } = await tx.media.deleteMany({ where: { ...isForgotten, id: { in: free.map((file) => file.id) } } });
    return count;
  }, { timeout: 60_000 }); // many big files need more than the usual 5 seconds
}

/** Cleans now and then every hour. */
export function startCleaner(db: PrismaClient): void {
  const clean = () => {
    removeForgottenFiles(db).catch((error: Error) => console.error('Old files were not removed:', error.name));
  };
  clean();
  setInterval(clean, HOUR).unref(); // unref: the cleaner alone does not keep the program running
}
