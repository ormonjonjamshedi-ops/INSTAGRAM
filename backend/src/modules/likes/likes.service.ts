// Like посту. Количество считает toPostViews, здесь только поставить и забрать.
import { canReactToPost, canViewPost, notBlocked } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { makeCursor, type Page } from '../../core/page.js';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';
import { personFieldsFor, toPerson } from '../follows/follows.service.js';

const notFound = () => new AppError(404, 'NOT_FOUND');

export async function likePost(db: PrismaClient, myId: string, postId: string): Promise<void> {
  if (!(await canReactToPost(db, myId, postId))) {
    // Кто видит пост только через своё сохранение, получает 403. Остальные 404: они не узнают, что пост есть.
    throw (await canViewPost(db, myId, postId)) ? new AppError(403, 'FORBIDDEN') : notFound();
  }
  try {
    // skipDuplicates: два нажатия в один момент дают один like.
    await db.postLike.createMany({ data: { userId: myId, postId }, skipDuplicates: true });
  } catch (error) {
    // P2003: автор удалил пост сразу после нашей проверки.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') throw notFound();
    throw error;
  }
}

/** Права не проверяем: свой like можно забрать всегда. */
export async function unlikePost(db: PrismaClient, myId: string, postId: string): Promise<void> {
  await db.postLike.deleteMany({ where: { userId: myId, postId } });
}

/** Кто поставил like: новые сверху. Кто не видит пост, не видит и этот список. */
export async function listLikers(db: PrismaClient, myId: string, postId: string, { limit, after }: Page) {
  if (!(await canViewPost(db, myId, postId))) throw notFound();
  const rows = await db.postLike.findMany({
    where: {
      postId,
      user: notBlocked(myId),
      ...(after && { OR: [{ createdAt: { lt: after.date } }, { createdAt: after.date, userId: { lt: after.id } }] }),
    },
    orderBy: [{ createdAt: 'desc' }, { userId: 'desc' }],
    take: limit + 1, // одна лишняя строка показывает, что есть ещё страница
    select: { createdAt: true, user: { select: personFieldsFor(myId) } },
  });
  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  return {
    items: shown.map((row) => toPerson(row.user)),
    nextCursor: rows.length > limit && last ? makeCursor({ date: last.createdAt, id: last.user.id }) : null,
  };
}
