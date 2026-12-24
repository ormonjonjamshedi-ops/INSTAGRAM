// Removes the files that nobody uses: they were uploaded, but no post and no avatar took them.
import type { PrismaClient } from '../../generated/prisma/client.js';

const HOUR = 60 * 60 * 1000;
const MAX_AGE = 24 * HOUR;

/** Returns how many files were removed. */
export async function removeForgottenFiles(db: PrismaClient, now = new Date()): Promise<number> {
  const { count } = await db.media.deleteMany({
    where: { postId: null, avatarOf: null, createdAt: { lt: new Date(now.getTime() - MAX_AGE) } },
  });
  return count;
}

/** Cleans now and then every hour. */
export function startCleaner(db: PrismaClient): void {
  const clean = () => {
    removeForgottenFiles(db).catch((error: Error) => console.error('Old files were not removed:', error.name));
  };
  clean();
  setInterval(clean, HOUR).unref(); // unref: the cleaner alone does not keep the program running
}
