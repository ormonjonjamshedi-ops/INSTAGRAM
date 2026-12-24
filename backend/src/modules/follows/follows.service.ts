// Правила подписок: кто на кого подписан и чей запрос ещё ждёт ответа.
import { AppError } from '../../core/errors.js';
import type { PrismaClient } from '../../generated/prisma/client.js';

/** Что показывает кнопка: подписаться, запрос отправлен, вы подписаны. */
export type FollowState = 'none' | 'requested' | 'following';

/** Подписывает меня на человека. На закрытый аккаунт уходит запрос. */
export async function follow(db: PrismaClient, myId: string, targetId: string): Promise<FollowState> {
  if (myId === targetId) throw new AppError(400, 'CANNOT_FOLLOW_SELF');

  return db.$transaction(async (tx) => {
    // Блокируем строку человека, чтобы он не закрыл аккаунт посреди нашей подписки.
    const [target] = await tx.$queryRaw<{ isPrivate: boolean }[]>`
      SELECT "isPrivate" FROM "User" WHERE "id" = ${targetId} FOR NO KEY UPDATE`;
    if (!target) throw new AppError(404, 'NOT_FOUND');

    const pair = { followerId: myId, targetId };
    const old = await tx.follow.findUnique({ where: { followerId_targetId: pair }, select: { status: true } });
    // Принятая подписка остаётся принятой, даже если аккаунт потом закрыли.
    if (old?.status === 'ACCEPTED') return 'following';

    const status = target.isPrivate ? 'PENDING' : 'ACCEPTED';
    // upsert: создаёт строку, а если старый запрос уже есть, меняет его статус.
    await tx.follow.upsert({
      where: { followerId_targetId: pair },
      create: { ...pair, status },
      update: { status },
    });
    return status === 'ACCEPTED' ? 'following' : 'requested';
  });
}

/** Убирает мою подписку или мой запрос. Если их нет, ничего не происходит. */
export async function unfollow(db: PrismaClient, myId: string, targetId: string): Promise<void> {
  await db.follow.deleteMany({ where: { followerId: myId, targetId } });
}
