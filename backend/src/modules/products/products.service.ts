// The shop. A product is a post with a price (docs/adr/0008), so likes, comments, reports and rights are the usual ones.
import { canViewContent, notBlocked, refuseBlocked } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { makeCursor, type Page } from '../../core/page.js';
import { usernameRule } from '../../core/user-rules.js';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { getPost, lockUser, putFiles, toPostViews, type PostView } from '../posts/posts.service.js';
import type { NewProduct, ProductChanges } from './products.schema.js';

/** Everybody decides about himself. When it is off, the goods are hidden from the profile and the feed, but not deleted. */
export async function setSeller(db: PrismaClient, myId: string, isSeller: boolean): Promise<void> {
  await db.user.update({ where: { id: myId }, data: { isSeller }, select: { id: true } });
}

export async function createProduct(db: PrismaClient, myId: string, { caption, mediaIds, ...product }: NewProduct): Promise<PostView> {
  const id = await db.$transaction(async (tx) => {
    await lockUser(tx, myId);
    const { isSeller } = await tx.user.findUniqueOrThrow({ where: { id: myId }, select: { isSeller: true } });
    if (!isSeller) throw new AppError(403, 'NOT_SELLER');
    // The hashtags are not kept: a product is not shown on the page of a hashtag.
    const post = await tx.post.create({ data: { authorId: myId, caption, product: { create: product } }, select: { id: true } });
    await putFiles(tx, myId, post.id, mediaIds, ['IMAGE']);
    return post.id;
  });
  return getPost(db, myId, id);
}

/** Changes only what was sent. `mediaIds` is the whole new list. */
export async function editProduct(db: PrismaClient, myId: string, id: string, { caption, mediaIds, ...product }: ProductChanges): Promise<PostView> {
  await checkOwner(db, myId, id);
  await db.$transaction(async (tx) => {
    await lockUser(tx, myId);
    const { count } = await tx.post.updateMany({ where: { id }, data: { caption, editedAt: new Date() } });
    if (count === 0) throw new AppError(404, 'NOT_FOUND'); // it was deleted a moment ago
    await tx.product.update({ where: { postId: id }, data: product });
    if (mediaIds) {
      await putFiles(tx, myId, id, mediaIds, ['IMAGE']);
      await tx.media.deleteMany({ where: { postId: id, id: { notIn: mediaIds } } });
    }
  });
  return getPost(db, myId, id);
}

/** Doing it twice is not an error. */
export async function setSold(db: PrismaClient, myId: string, id: string, isSold: boolean): Promise<PostView> {
  await checkOwner(db, myId, id);
  await db.product.updateMany({ where: { postId: id }, data: { soldAt: isSold ? new Date() : null } });
  return getPost(db, myId, id);
}

/** Whoever cannot see the product gets 404, so nobody learns that it exists. A usual post is not a product. */
async function checkOwner(db: PrismaClient, myId: string, id: string): Promise<void> {
  const post = await getPost(db, myId, id);
  if (!post.product) throw new AppError(404, 'NOT_FOUND');
  if (!post.viewer.isOwner) throw new AppError(403, 'FORBIDDEN');
}

/** The goods of a person for the profile, the sold ones too. */
export async function listProducts(db: PrismaClient, viewerId: string, typedName: string, page: Page) {
  const username = usernameRule.safeParse(typedName).data;
  const seller = username === undefined ? null : await db.user.findUnique({ where: { username }, select: { id: true } });
  if (!seller) throw new AppError(404, 'NOT_FOUND');
  await refuseBlocked(db, viewerId, seller.id);
  if (!(await canViewContent(db, viewerId, seller.id))) throw new AppError(403, 'PRIVATE_ACCOUNT');
  return findNewest(db, viewerId, { product: { isNot: null }, author: { id: seller.id, isSeller: true } }, page);
}

/** The goods for the feed: only open accounts, and never my own ones or the sold ones. */
export function listSuggested(db: PrismaClient, myId: string, page: Page) {
  return findNewest(db, myId, {
    product: { soldAt: null },
    author: { ...notBlocked(myId), id: { not: myId }, isSeller: true, isPrivate: false },
  }, page);
}

async function findNewest(db: PrismaClient, viewerId: string, where: Prisma.PostWhereInput, { limit, after }: Page) {
  const rows = await db.post.findMany({
    where: {
      ...where,
      ...(after && { OR: [{ createdAt: { lt: after.date } }, { createdAt: after.date, id: { lt: after.id } }] }),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1, // one more row shows that there is a next part
    select: { id: true, createdAt: true },
  });
  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  return {
    items: await toPostViews(db, viewerId, shown.map((row) => row.id)),
    nextCursor: rows.length > limit && last ? makeCursor({ date: last.createdAt, id: last.id }) : null,
  };
}
