// Who may see what. Every module asks here and does not write its own check.
import type { PrismaClient } from '../generated/prisma/client.js';

/** Posts, lists and the phone: the owner, everybody for an open account, accepted followers for a private one. */
export async function canViewContent(db: PrismaClient, viewerId: string, ownerId: string): Promise<boolean> {
  if (viewerId === ownerId) return true;
  const owner = await db.user.findFirst({
    where: { id: ownerId, OR: [{ isPrivate: false }, { followers: { some: { followerId: viewerId, status: 'ACCEPTED' } } }] },
    select: { id: true },
  });
  return owner !== null;
}
