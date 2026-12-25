// Notifications. They have no table of their own: a like, a comment and a follow already say who, what and when.
// So a like that was taken back leaves the list by itself (R-069). We only keep the moment up to which I have seen them.
import { notBlocked, visibleComments, visiblePosts } from '../../core/access.js';
import { mediaUrl } from '../../core/media-url.js';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { personFieldsFor, toPerson, type FollowState } from '../follows/follows.service.js';
import { makeSpotCursor, type Spot, type SpotPage } from './notifications.schema.js';

type Kind = 'POST_LIKE' | 'COMMENT_LIKE' | 'COMMENT' | 'REPLY' | 'FOLLOW' | 'FOLLOW_REQUEST';
export type NotificationView = {
  key: string; // the same event always has the same key
  type: Kind;
  actor: { id: string; username: string; fullName: string; avatarUrl: string | null };
  createdAt: string;
  post: { id: string; cover: { kind: 'IMAGE' | 'VIDEO' | 'AUDIO'; url: string } | null } | null; // null for a follow
  text: string | null; // the beginning of a comment, null when it has only a photo
  followState: FollowState | null; // do I follow this new follower back? null for everything else
};

// Which rows are notifications for me? My own actions are not (R-068).
// After a block nothing from that person is shown (R-070).
// Under the post of another person I must still see the post, otherwise its comments stay hidden (R-023).
const likesOfMyPosts = (myId: string): Prisma.PostLikeWhereInput => ({ userId: { not: myId }, user: notBlocked(myId), post: { authorId: myId } });
const likesOfMyComments = (myId: string): Prisma.CommentLikeWhereInput =>
  ({ userId: { not: myId }, user: notBlocked(myId), comment: { authorId: myId, post: visiblePosts(myId) } });
const commentsForMe = (myId: string): Prisma.CommentWhereInput => ({
  AND: [visibleComments(myId)],
  authorId: { not: myId },
  OR: [{ post: { authorId: myId } }, { parent: { authorId: myId }, post: visiblePosts(myId) }],
});

const personFields = { select: { id: true, username: true, fullName: true, avatarId: true } } as const; // never the email or the phone
const postFields = {
  select: { id: true, media: { orderBy: { position: 'asc' }, take: 1, select: { id: true, kind: true } } },
} as const;

type Found = { spot: Spot; view: NotificationView };

/** The newest first. Every table gives one part, then the parts are put together. */
export async function listNotifications(db: PrismaClient, myId: string, { limit, after }: SpotPage) {
  const take = limit + 1; // one more row shows that there is a next part
  const [me, ...parts] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: myId }, select: { notificationsSeenAt: true } }),
    findPostLikes(db, myId, after, take),
    findCommentLikes(db, myId, after, take),
    findComments(db, myId, after, take),
    findFollows(db, myId, after, take),
  ]);
  // The sort keeps the order of equal rows, so inside one table the order of the database stays.
  const rows = parts.flat().sort((a, b) => b.spot.date.getTime() - a.spot.date.getTime() || a.spot.table - b.spot.table);
  const last = rows[limit - 1];
  return {
    items: rows.slice(0, limit).map((row) => row.view),
    nextCursor: rows.length > limit && last ? makeSpotCursor(last.spot) : null,
    seenAt: me.notificationsSeenAt?.toISOString() ?? null, // what is newer than this is new for me
  };
}

/** The number in the menu: the requests that wait for my answer and everything that I have not seen. */
export async function countNew(db: PrismaClient, myId: string): Promise<number> {
  const { notificationsSeenAt: seenAt } = await db.user.findUniqueOrThrow({ where: { id: myId }, select: { notificationsSeenAt: true } });
  const isNew = seenAt ? { createdAt: { gt: seenAt } } : {};
  const counts = await Promise.all([
    db.postLike.count({ where: { ...likesOfMyPosts(myId), ...isNew } }),
    db.commentLike.count({ where: { ...likesOfMyComments(myId), ...isNew } }),
    db.comment.count({ where: { ...commentsForMe(myId), ...isNew } }),
    db.follow.count({ where: { targetId: myId, status: 'ACCEPTED', ...isNew } }),
    db.follow.count({ where: { targetId: myId, status: 'PENDING' } }), // it stays until I answer (R-019)
  ]);
  return counts.reduce((sum, count) => sum + count, 0);
}

/** I have seen everything up to this moment. The mark only moves forward, and never into the future. */
export async function markSeen(db: PrismaClient, myId: string, until: Date): Promise<void> {
  const seenAt = new Date(Math.min(until.getTime(), Date.now()));
  await db.user.updateMany({
    where: { id: myId, OR: [{ notificationsSeenAt: null }, { notificationsSeenAt: { lt: seenAt } }] },
    data: { notificationsSeenAt: seenAt },
  });
}

/**
 * The rows of one table that stand lower in the list than `after`. With the same date the tables go one by one,
 * and inside the table where the last part ended `lower` compares the keys.
 */
function below<T>(after: Spot | null, table: number, lower: (ids: string[]) => T[]) {
  if (!after) return {};
  if (table < after.table) return { createdAt: { lt: after.date } };
  if (table > after.table) return { createdAt: { lte: after.date } };
  return { OR: [{ createdAt: { lt: after.date } }, ...lower(after.ids).map((key) => ({ createdAt: after.date, ...key }))] };
}

async function findPostLikes(db: PrismaClient, myId: string, after: Spot | null, take: number): Promise<Found[]> {
  const rows = await db.postLike.findMany({
    where: { AND: [likesOfMyPosts(myId), below(after, 0, ([userId, postId]) => [{ userId: { lt: userId } }, { userId, postId: { lt: postId } }])] },
    orderBy: [{ createdAt: 'desc' }, { userId: 'desc' }, { postId: 'desc' }],
    take,
    select: { userId: true, postId: true, createdAt: true, user: personFields, post: postFields },
  });
  return rows.map((row) => found(0, [row.userId, row.postId], 'POST_LIKE', row.user, row.createdAt, row.post));
}

async function findCommentLikes(db: PrismaClient, myId: string, after: Spot | null, take: number): Promise<Found[]> {
  const rows = await db.commentLike.findMany({
    where: { AND: [likesOfMyComments(myId), below(after, 1, ([userId, commentId]) => [{ userId: { lt: userId } }, { userId, commentId: { lt: commentId } }])] },
    orderBy: [{ createdAt: 'desc' }, { userId: 'desc' }, { commentId: 'desc' }],
    take,
    select: { userId: true, commentId: true, createdAt: true, user: personFields, comment: { select: { text: true, post: postFields } } },
  });
  return rows.map((row) => found(1, [row.userId, row.commentId], 'COMMENT_LIKE', row.user, row.createdAt, row.comment.post, row.comment.text));
}

/** One comment is one notification, also when both the post and the main comment are mine: then it is a reply. */
async function findComments(db: PrismaClient, myId: string, after: Spot | null, take: number): Promise<Found[]> {
  const rows = await db.comment.findMany({
    where: { AND: [commentsForMe(myId), below(after, 2, ([id]) => [{ id: { lt: id } }])] },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take,
    select: { id: true, text: true, createdAt: true, author: personFields, post: postFields, parent: { select: { authorId: true } } },
  });
  return rows.map((row) =>
    found(2, [row.id], row.parent?.authorId === myId ? 'REPLY' : 'COMMENT', row.author, row.createdAt, row.post, row.text));
}

async function findFollows(db: PrismaClient, myId: string, after: Spot | null, take: number): Promise<Found[]> {
  const rows = await db.follow.findMany({
    where: { AND: [{ targetId: myId }, below(after, 3, ([followerId]) => [{ followerId: { lt: followerId } }])] },
    orderBy: [{ createdAt: 'desc' }, { followerId: 'desc' }],
    take,
    select: { followerId: true, status: true, createdAt: true, follower: { select: personFieldsFor(myId) } },
  });
  return rows.map(({ follower, followerId, status, createdAt }) => {
    const { spot, view } = found(3, [followerId], status === 'PENDING' ? 'FOLLOW_REQUEST' : 'FOLLOW', follower, createdAt);
    return { spot, view: { ...view, followState: status === 'PENDING' ? null : toPerson(follower).followState } };
  });
}

type PersonRow = Prisma.UserGetPayload<typeof personFields>;
type PostRow = Prisma.PostGetPayload<typeof postFields>;

function found(table: number, ids: string[], type: Kind, { id, username, fullName, avatarId }: PersonRow, date: Date, post?: PostRow, text?: string): Found {
  const cover = post?.media[0];
  return {
    spot: { date, table, ids },
    view: {
      key: [table, ...ids].join(':'),
      type,
      actor: { id, username, fullName, avatarUrl: mediaUrl(avatarId) },
      createdAt: date.toISOString(),
      post: post ? { id: post.id, cover: cover ? { kind: cover.kind, url: mediaUrl(cover.id)! } : null } : null,
      text: text ? shorten(text) : null,
      followState: null,
    },
  };
}

const MAX_TEXT = 100;

/** The beginning of a comment. Array.from does not cut an emoji in two. */
function shorten(text: string): string {
  const letters = Array.from(text);
  return letters.length > MAX_TEXT ? `${letters.slice(0, MAX_TEXT).join('')}…` : text;
}
