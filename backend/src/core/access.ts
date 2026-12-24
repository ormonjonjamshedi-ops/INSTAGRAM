// Кто что может видеть. Все функции проекта спрашивают здесь и не пишут свою проверку.
import type { PrismaClient } from '../generated/prisma/client.js';

/** Может ли зритель видеть посты и списки этого аккаунта? */
export async function canViewContent(db: PrismaClient, viewerId: string, ownerId: string): Promise<boolean> {
  // Берём из базы: закрыт ли аккаунт и подписан ли на него зритель.
  const owner = await db.user.findUnique({
    where: { id: ownerId },
    select: {
      isPrivate: true,
      // Считается только принятая подписка. Запрос в ожидании прав не даёт.
      followers: { where: { followerId: viewerId, status: 'ACCEPTED' }, select: { followerId: true } },
    },
  });
  if (!owner) return false; // такого аккаунта нет

  const isMine = viewerId === ownerId; // это мой аккаунт
  const isFollower = owner.followers.length > 0; // я принятый подписчик
  return isMine || !owner.isPrivate || isFollower;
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
