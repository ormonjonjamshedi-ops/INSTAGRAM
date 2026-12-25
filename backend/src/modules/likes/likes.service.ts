// Like посту. Количество считает toPostViews, здесь только поставить и забрать.
import { canReactToPost, canViewPost } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';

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
