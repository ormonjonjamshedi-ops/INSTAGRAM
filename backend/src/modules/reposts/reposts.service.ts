// Репосты: сделать, отменить и показать в профиле.
import { canViewContent, canViewPost, notBlocked, refuseBlocked } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { makeCursor, type Page } from '../../core/page.js';
import { usernameRule } from '../../core/user-rules.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { toPostViews } from '../posts/posts.service.js';

export async function repostPost(db: PrismaClient, myId: string, postId: string): Promise<void> {
  if (!(await canViewPost(db, myId, postId))) throw new AppError(404, 'NOT_FOUND');
  // Репост уже есть: ничего не меняем, даже если автор потом закрыл аккаунт.
  if (await db.repost.findUnique({ where: { userId_postId: { userId: myId, postId } }, select: { id: true } })) return;

  await db.$transaction(async (tx) => {
    // FOR SHARE: пока мы не закончим, автор не закроет аккаунт и не удалит пост. Поэтому каждый репост
    // закрытого аккаунта сделан раньше закрытия, и core/access может ему верить (R-024).
    const [author] = await tx.$queryRaw<{ id: string; isPrivate: boolean }[]>`
      SELECT "User"."id", "User"."isPrivate" FROM "Post" JOIN "User" ON "User"."id" = "Post"."authorId"
      WHERE "Post"."id" = ${postId} FOR SHARE`;
    if (!author) throw new AppError(404, 'NOT_FOUND'); // пост удалили только что
    if (author.id === myId || author.isPrivate) throw new AppError(403, 'CANNOT_REPOST');
    if ((await tx.product.count({ where: { postId } })) > 0) throw new AppError(403, 'CANNOT_REPOST'); // товар живёт только у продавца
    // skipDuplicates: два нажатия в один момент дают один репост.
    await tx.repost.createMany({ data: { userId: myId, postId }, skipDuplicates: true });
  });
}

/** Права не проверяем: свой репост можно отменить всегда. */
export async function cancelRepost(db: PrismaClient, myId: string, postId: string): Promise<void> {
  await db.repost.deleteMany({ where: { userId: myId, postId } });
}

/** Репосты для профиля, новые сначала. Кто видит профиль человека, тот видит и все его репосты (R-024). */
export async function listReposts(db: PrismaClient, viewerId: string, typedName: string, { limit, after }: Page) {
  const username = usernameRule.safeParse(typedName).data;
  const owner = username === undefined ? null : await db.user.findUnique({ where: { username }, select: { id: true } });
  if (!owner) throw new AppError(404, 'NOT_FOUND');
  await refuseBlocked(db, viewerId, owner.id);
  if (!(await canViewContent(db, viewerId, owner.id))) throw new AppError(403, 'PRIVATE_ACCOUNT');

  const rows = await db.repost.findMany({
    where: {
      userId: owner.id,
      post: { author: notBlocked(viewerId) },
      ...(after && { OR: [{ createdAt: { lt: after.date } }, { createdAt: after.date, id: { lt: after.id } }] }),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1, // лишняя строка показывает, что есть продолжение
    select: { id: true, postId: true, createdAt: true },
  });

  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  return {
    items: await toPostViews(db, viewerId, shown.map((row) => row.postId)),
    nextCursor: rows.length > limit && last ? makeCursor({ date: last.createdAt, id: last.id }) : null,
  };
}
