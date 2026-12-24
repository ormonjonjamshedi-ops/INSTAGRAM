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

/**
 * Может ли зритель видеть этот пост?
 * Если поста нет, ответ тоже false: чужой не узнает, что скрытый пост существует.
 */
export async function canViewPost(db: PrismaClient, viewerId: string, postId: string): Promise<boolean> {
  // Узнаём, кто автор поста.
  const post = await db.post.findUnique({ where: { id: postId }, select: { authorId: true } });
  if (!post) return false;

  // Функции 010 (сохранённое) и 011 (репосты) добавят свои исключения здесь.
  return canViewContent(db, viewerId, post.authorId);
}
