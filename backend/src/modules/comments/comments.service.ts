// Comments and replies: writing, showing, liking and deleting them.
import { canReactToPost, canViewPost, notBlocked, visibleComments } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { mediaUrl, photoFields, toPhoto, type PhotoView } from '../../core/media-url.js';
import { makeCursor, type Page } from '../../core/page.js';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';
import { lockUser } from '../posts/posts.service.js';
import { makeLikedCursor, type LikedPage, type LikedPlace, type NewComment } from './comments.schema.js';

export type CommentView = {
  id: string;
  parentId: string | null; // null = a comment of the post itself, not a reply
  author: { id: string; username: string; fullName: string; avatarUrl: string | null };
  text: string; // empty when there is only a photo
  photo: PhotoView | null;
  createdAt: string;
  counts: { likes: number; replies: number };
  viewer: { liked: boolean; canDelete: boolean };
};

/** The comments of a post without the replies: most liked first, then the newest. */
export async function listComments(db: PrismaClient, viewerId: string, postId: string, { limit, after }: LikedPage) {
  if (!(await canViewPost(db, viewerId, postId))) throw notFound();

  // The database can sort by the number of likes, but it cannot start from a given number.
  // So we take the short rows of all comments and choose the next part here.
  const rows = await db.comment.findMany({
    where: { postId, parentId: null, author: notBlocked(viewerId) },
    orderBy: [{ likes: { _count: 'desc' } }, { createdAt: 'desc' }, { id: 'desc' }],
    select: { id: true, createdAt: true, _count: { select: { likes: true } } },
  });
  const places = rows.map((row): LikedPlace => ({ id: row.id, date: row.createdAt, likes: row._count.likes }));
  const rest = after ? places.filter((place) => isAfter(place, after)) : places;

  const shown = rest.slice(0, limit);
  const last = shown.at(-1);
  return {
    items: await toCommentViews(db, viewerId, shown.map((place) => place.id)),
    nextCursor: rest.length > limit && last ? makeLikedCursor(last) : null,
    canReact: await canReactToPost(db, viewerId, postId), // may the viewer write and like here?
  };
}

/** Does `place` stand lower in the list than `last`? */
function isAfter(place: LikedPlace, last: LikedPlace): boolean {
  if (place.likes !== last.likes) return place.likes < last.likes;
  if (place.date.getTime() !== last.date.getTime()) return place.date < last.date;
  return place.id < last.id;
}

/** The replies to a comment: the oldest first. */
export async function listReplies(db: PrismaClient, viewerId: string, commentId: string, { limit, after }: Page) {
  const { postId } = await findComment(db, viewerId, commentId);
  if (!(await canViewPost(db, viewerId, postId))) throw notFound();

  const rows = await db.comment.findMany({
    where: {
      parentId: commentId,
      author: notBlocked(viewerId),
      ...(after && { OR: [{ createdAt: { gt: after.date } }, { createdAt: after.date, id: { gt: after.id } }] }),
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: limit + 1, // one more row shows that there is a next part
    select: { id: true, createdAt: true },
  });

  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  return {
    items: await toCommentViews(db, viewerId, shown.map((row) => row.id)),
    nextCursor: rows.length > limit && last ? makeCursor({ date: last.createdAt, id: last.id }) : null,
  };
}

export async function addComment(db: PrismaClient, myId: string, postId: string, { text, parentId, mediaId }: NewComment): Promise<CommentView> {
  await checkCanReact(db, myId, postId);
  const mainId = parentId && (await findMainComment(db, myId, postId, parentId));
  const id = await orNotFound(db.$transaction(async (tx) => {
    // Before the comment is written: later two comments with photos could wait for each other forever.
    if (mediaId) await lockUser(tx, myId);
    const comment = await tx.comment.create({ data: { postId, authorId: myId, text, parentId: mainId }, select: { id: true } });
    if (mediaId) await takePhoto(tx, myId, comment.id, mediaId);
    return comment.id;
  }));
  const [comment] = await toCommentViews(db, myId, [id]);
  if (!comment) throw notFound(); // it was deleted a moment ago
  return comment;
}

/** Puts my free photo into the comment. We do not say why a file is bad: nobody may learn about the files of others. */
async function takePhoto(tx: Prisma.TransactionClient, myId: string, commentId: string, mediaId: string): Promise<void> {
  const { count } = await tx.media.updateMany({
    where: { id: mediaId, ownerId: myId, postId: null, messageId: null, commentId: null, avatarOf: null, groupPhotoOf: null, story: null, kind: 'IMAGE' },
    data: { commentId },
  });
  if (count === 0) throw new AppError(400, 'VALIDATION_ERROR', { mediaId: 'INVALID' });
}

/** The writer deletes his comment, the owner of the post any comment. The database removes the replies, likes and photos itself. */
export async function deleteComment(db: PrismaClient, myId: string, id: string): Promise<void> {
  const { authorId, post, postId } = await findComment(db, myId, id);
  if (![authorId, post.authorId].includes(myId)) throw await refusal(db, myId, postId);
  await db.comment.deleteMany({ where: { id } });
}

export async function likeComment(db: PrismaClient, myId: string, commentId: string): Promise<void> {
  const { postId } = await findComment(db, myId, commentId);
  await checkCanReact(db, myId, postId);
  // skipDuplicates: two presses at the same moment make one like.
  await orNotFound(db.commentLike.createMany({ data: { userId: myId, commentId }, skipDuplicates: true }));
}

/** It does not check rights: I may always take back my own like. */
export async function unlikeComment(db: PrismaClient, myId: string, commentId: string): Promise<void> {
  await db.commentLike.deleteMany({ where: { userId: myId, commentId } });
}

/** There is only one level: a reply to a reply belongs to the same comment as the reply itself. */
async function findMainComment(db: PrismaClient, myId: string, postId: string, id: string): Promise<string> {
  const answered = await db.comment.findFirst({ where: { AND: [{ id, postId }, visibleComments(myId)] }, select: { id: true, parentId: true } });
  if (!answered) throw notFound();
  return answered.parentId ?? answered.id;
}

/** Turns the ids of comments into what the site shows, in the same order. It does NOT check rights. */
async function toCommentViews(db: PrismaClient, viewerId: string, ids: string[]): Promise<CommentView[]> {
  const rows = await db.comment.findMany({
    where: { id: { in: ids } },
    select: {
      id: true, parentId: true, text: true, createdAt: true, photo: photoFields,
      // Never add the email, the phone or the birthday here.
      author: { select: { id: true, username: true, fullName: true, avatarId: true } },
      post: { select: { authorId: true } },
      likes: { where: { userId: viewerId }, select: { userId: true } }, // has the viewer liked it?
      _count: { select: { likes: true, replies: { where: { author: notBlocked(viewerId) } } } },
    },
  });

  const views = new Map(rows.map(({ author, post, photo, likes, _count, createdAt, ...comment }) => {
    const { avatarId, ...person } = author;
    const view: CommentView = {
      ...comment,
      author: { ...person, avatarUrl: mediaUrl(avatarId) },
      photo: toPhoto(photo),
      createdAt: createdAt.toISOString(),
      counts: _count,
      viewer: { liked: likes.length > 0, canDelete: [author.id, post.authorId].includes(viewerId) },
    };
    return [comment.id, view];
  }));

  // The database gives the comments in any order, the list decides the right one.
  return ids.flatMap((id) => views.get(id) ?? []);
}

/** A comment hidden by a block looks missing. My own one is always mine: I may delete it. */
async function findComment(db: PrismaClient, viewerId: string, id: string) {
  const comment = await db.comment.findFirst({
    where: { id, OR: [{ authorId: viewerId }, visibleComments(viewerId)] },
    select: { postId: true, authorId: true, post: { select: { authorId: true } } },
  });
  if (!comment) throw notFound();
  return comment;
}

/** Stops the request of a person who may not write and like here. */
async function checkCanReact(db: PrismaClient, myId: string, postId: string): Promise<void> {
  if (!(await canReactToPost(db, myId, postId))) throw await refusal(db, myId, postId);
}

/** Whoever sees the post gets 403. The others get 404, so nobody learns that it exists. */
async function refusal(db: PrismaClient, myId: string, postId: string): Promise<AppError> {
  return (await canViewPost(db, myId, postId)) ? new AppError(403, 'FORBIDDEN') : notFound();
}

const notFound = () => new AppError(404, 'NOT_FOUND');

/** P2003: the post or the comment was deleted after our check. */
async function orNotFound<T>(saving: Promise<T>): Promise<T> {
  try {
    return await saving;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') throw notFound();
    throw error;
  }
}
