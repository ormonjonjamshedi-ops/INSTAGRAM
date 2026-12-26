// Ads. The owner shows his own post to more people for some days. Nobody pays. The post itself does not change.
import { notBlocked } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { makeCursor, type Page } from '../../core/page.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { getPost, lockUser, toPostViews, type PostView } from '../posts/posts.service.js';
import { onlyVideo, toReelViews } from '../reels/reels.service.js';
import type { AdPlace } from './ads.schema.js';

const DAY = 24 * 60 * 60 * 1000;

export async function startAd(db: PrismaClient, myId: string, postId: string, days: number): Promise<PostView> {
  const post = await checkOwner(db, myId, postId);
  if (post.product) throw new AppError(403, 'PRODUCT'); // the feed shows the goods by itself
  await db.$transaction(async (tx) => {
    await lockUser(tx, myId); // two requests at once must not start it twice
    const { isPrivate } = await tx.user.findUniqueOrThrow({ where: { id: myId }, select: { isPrivate: true } });
    if (isPrivate) throw new AppError(403, 'PRIVATE_ACCOUNT');
    const now = new Date();
    const running = await tx.ad.count({ where: { postId, endsAt: { gt: now } } });
    if (running > 0) throw new AppError(409, 'ALREADY_AD');
    const time = { startedAt: now, endsAt: new Date(now.getTime() + days * DAY) };
    await tx.ad.upsert({ where: { postId }, create: { postId, ...time }, update: time });
  });
  return getPost(db, myId, postId);
}

/** Doing it twice is not an error. */
export async function stopAd(db: PrismaClient, myId: string, postId: string): Promise<PostView> {
  await checkOwner(db, myId, postId);
  await db.ad.deleteMany({ where: { postId } });
  return getPost(db, myId, postId);
}

/** Whoever cannot see the post gets 404, so nobody learns that it exists. */
async function checkOwner(db: PrismaClient, myId: string, postId: string): Promise<PostView> {
  const post = await getPost(db, myId, postId);
  if (!post.viewer.isOwner) throw new AppError(403, 'FORBIDDEN');
  return post;
}

/** The ads for me, the last started first. All rules about who sees an ad are here. */
export async function listAds(db: PrismaClient, myId: string, place: AdPlace, { limit, after }: Page) {
  const rows = await db.ad.findMany({
    where: {
      endsAt: { gt: new Date() },
      post: {
        author: { ...notBlocked(myId), id: { not: myId }, isPrivate: false, bannedAt: null },
        ...(place === 'reels' && onlyVideo),
      },
      ...(after && { OR: [{ startedAt: { lt: after.date } }, { startedAt: after.date, postId: { lt: after.id } }] }),
    },
    orderBy: [{ startedAt: 'desc' }, { postId: 'desc' }],
    take: limit + 1, // one more row shows that there is a next part
    select: { postId: true, startedAt: true },
  });
  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  const ids = shown.map((row) => row.postId);
  return {
    items: place === 'reels' ? await toReelViews(db, myId, ids) : await toPostViews(db, myId, ids),
    nextCursor: rows.length > limit && last ? makeCursor({ date: last.startedAt, id: last.postId }) : null,
  };
}
