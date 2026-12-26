// Reels: the posts with one video and nothing else. This file finds them and adds what their screen needs.
import { canViewContent, refuseBlocked, visiblePosts } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { mediaUrl } from '../../core/media-url.js';
import { makeCursor, type Page, type Place } from '../../core/page.js';
import { usernameRule } from '../../core/user-rules.js';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { followStateOf, type FollowState, type UserCard } from '../follows/follows.service.js';
import { toPostViews, type PostView } from '../posts/posts.service.js';

export type ReelView = {
  post: PostView;
  followState: FollowState; // me and the author
  likedBy: UserCard[]; // only people I follow, the last like first
};

const MAX_LIKED_BY = 3;

/** The first file of a post has position 0, so a post with a second file always has a bigger one. */
export const onlyVideo: Prisma.PostWhereInput = {
  media: { some: { kind: 'VIDEO' }, none: { OR: [{ kind: 'IMAGE' }, { position: { gt: 0 } }] } },
};
const reelsFor = (viewerId: string): Prisma.PostWhereInput => ({ AND: [onlyVideo, visiblePosts(viewerId)] });

const followedBy = (myId: string): Prisma.UserWhereInput => ({ followers: { some: { followerId: myId, status: 'ACCEPTED' } } });

const olderThan = (after: Place | null): Prisma.PostWhereInput =>
  after ? { OR: [{ createdAt: { lt: after.date } }, { createdAt: after.date, id: { lt: after.id } }] } : {};

/** All reels I may see, new first. */
export async function listReels(db: PrismaClient, myId: string, page: Page) {
  const { ids, nextCursor } = await findNewest(db, reelsFor(myId), page);
  return { items: await toReelViews(db, myId, ids), nextCursor };
}

/** The reels that people I follow have liked. The last like decides the place. */
export async function listFriendsReels(db: PrismaClient, myId: string, { limit, after }: Page) {
  const rows = await db.postLike.groupBy({
    by: ['postId'],
    where: { user: followedBy(myId), post: reelsFor(myId) },
    _max: { createdAt: true },
    ...(after && {
      having: { OR: [{ createdAt: { _max: { lt: after.date } } }, { createdAt: { _max: { equals: after.date } }, postId: { lt: after.id } }] },
    }),
    orderBy: [{ _max: { createdAt: 'desc' } }, { postId: 'desc' }],
    take: limit + 1, // one more row shows that there is a next part
  });
  const { ids, nextCursor } = cut(rows.map((row) => ({ id: row.postId, date: row._max.createdAt! })), limit);
  return { items: await toReelViews(db, myId, ids), nextCursor };
}

/** One reel for its own link. A hidden post, a missing post and a post that is not a reel give the same answer. */
export async function getReel(db: PrismaClient, myId: string, id: string): Promise<ReelView> {
  const found = await db.post.findFirst({ where: { AND: [{ id }, reelsFor(myId)] }, select: { id: true } });
  const [reel] = found ? await toReelViews(db, myId, [id]) : [];
  if (!reel) throw new AppError(404, 'NOT_FOUND');
  return reel;
}

/** The reels of a person for the profile. */
export async function listUserReels(db: PrismaClient, myId: string, typedName: string, page: Page) {
  const username = usernameRule.safeParse(typedName).data;
  const author = username === undefined ? null : await db.user.findUnique({ where: { username }, select: { id: true } });
  if (!author) throw new AppError(404, 'NOT_FOUND');
  await refuseBlocked(db, myId, author.id);
  if (!(await canViewContent(db, myId, author.id))) throw new AppError(403, 'PRIVATE_ACCOUNT');

  const { ids, nextCursor } = await findNewest(db, { AND: [onlyVideo, { authorId: author.id }] }, page);
  return { items: await toPostViews(db, myId, ids), nextCursor };
}

/** The reels I have liked and may still see. The last like is first. Nobody else gets this list. */
export async function listLikedReels(db: PrismaClient, myId: string, { limit, after }: Page) {
  const rows = await db.postLike.findMany({
    where: {
      userId: myId,
      post: reelsFor(myId),
      ...(after && { OR: [{ createdAt: { lt: after.date } }, { createdAt: after.date, postId: { lt: after.id } }] }),
    },
    orderBy: [{ createdAt: 'desc' }, { postId: 'desc' }],
    take: limit + 1,
    select: { postId: true, createdAt: true },
  });
  const { ids, nextCursor } = cut(rows.map((row) => ({ id: row.postId, date: row.createdAt })), limit);
  return { items: await toPostViews(db, myId, ids), nextCursor };
}

async function findNewest(db: PrismaClient, where: Prisma.PostWhereInput, { limit, after }: Page) {
  const rows = await db.post.findMany({
    where: { AND: [where, olderThan(after)] },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    select: { id: true, createdAt: true },
  });
  return cut(rows.map((row) => ({ id: row.id, date: row.createdAt })), limit);
}

/** Takes the extra row away and turns it into "there is more". */
function cut(rows: Place[], limit: number) {
  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  return { ids: shown.map((row) => row.id), nextCursor: rows.length > limit && last ? makeCursor(last) : null };
}

/** It does NOT check rights, like toPostViews. */
export async function toReelViews(db: PrismaClient, myId: string, ids: string[]): Promise<ReelView[]> {
  const [posts, authors, likes] = await Promise.all([
    toPostViews(db, myId, ids),
    db.user.findMany({
      where: { posts: { some: { id: { in: ids } } } },
      select: { id: true, isPrivate: true, followers: { where: { followerId: myId }, select: { status: true } } },
    }),
    db.postLike.findMany({
      where: { postId: { in: ids }, user: followedBy(myId) },
      orderBy: [{ createdAt: 'desc' }, { userId: 'desc' }],
      // Never add the email, the phone or the birthday here.
      select: { postId: true, user: { select: { id: true, username: true, fullName: true, avatarId: true } } },
    }),
  ]);
  const states = new Map(authors.map((author) => [author.id, followStateOf(author)]));

  return posts.map((post) => ({
    post,
    followState: states.get(post.author.id) ?? 'none',
    likedBy: likes.filter((like) => like.postId === post.id).slice(0, MAX_LIKED_BY)
      .map(({ user: { avatarId, ...person } }) => ({ ...person, avatarUrl: mediaUrl(avatarId) })),
  }));
}
