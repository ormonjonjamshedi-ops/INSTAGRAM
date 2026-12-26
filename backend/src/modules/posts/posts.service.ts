// Posts: making, showing, editing and deleting them.
import { canViewContent, canViewPost, onlyPosts, refuseBlocked, visibleComments } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { mediaUrl } from '../../core/media-url.js';
import { makeCursor, type Page } from '../../core/page.js';
import { usernameRule } from '../../core/user-rules.js';
import type { Currency, MediaKind, Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { findHashtags } from './hashtags.js';
import type { NewPost, PostChanges } from './posts.schema.js';

export type PostView = {
  id: string;
  author: { id: string; username: string; fullName: string; avatarUrl: string | null };
  caption: string;
  hashtags: string[];
  media: { id: string; kind: MediaKind; url: string; width: number; height: number }[];
  createdAt: string;
  editedAt: string | null;
  counts: { likes: number; comments: number; reposts: number };
  viewer: { liked: boolean; saved: boolean; reposted: boolean; canRepost: boolean; isOwner: boolean };
  product?: { title: string; priceCents: number; currency: Currency; isSold: boolean }; // only when it is a thing for sale
  ad?: { endsAt: string }; // only for the owner, while the post is an ad
};

/**
 * Turns the ids of posts into what the site shows, in the same order. A missing post is left out.
 * It does NOT check rights: ask canViewPost or canViewContent before you call it.
 */
export async function toPostViews(db: PrismaClient, viewerId: string, postIds: string[]): Promise<PostView[]> {
  const mine = { where: { userId: viewerId }, select: { userId: true } }; // has the viewer done it?
  const rows = await db.post.findMany({
    where: { id: { in: postIds } },
    select: {
      id: true, caption: true, createdAt: true, editedAt: true,
      // Never add the email, the phone or the birthday here.
      author: { select: { id: true, username: true, fullName: true, avatarId: true, isPrivate: true } },
      media: { orderBy: { position: 'asc' }, select: { id: true, kind: true, width: true, height: true } },
      likes: mine, saves: mine, reposts: mine,
      product: { select: { title: true, priceCents: true, currency: true, soldAt: true } },
      ad: { select: { endsAt: true } },
      _count: { select: { likes: true, comments: { where: visibleComments(viewerId) }, reposts: true } },
    },
  });

  const views = new Map(rows.map(({ author, media, likes, saves, reposts, product, ad, _count, ...post }) => {
    const { avatarId, isPrivate, ...person } = author;
    const isOwner = author.id === viewerId;
    const view: PostView = {
      id: post.id,
      author: { ...person, avatarUrl: mediaUrl(avatarId) },
      caption: post.caption,
      hashtags: findHashtags(post.caption),
      media: media.map((file) => ({ ...file, url: `/api/media/${file.id}` })),
      createdAt: post.createdAt.toISOString(),
      editedAt: post.editedAt?.toISOString() ?? null,
      counts: _count,
      viewer: {
        liked: likes.length > 0,
        saved: saves.length > 0,
        reposted: reposts.length > 0,
        canRepost: !isOwner && !isPrivate && !product,
        isOwner,
      },
      ...(product && { product: { title: product.title, priceCents: product.priceCents, currency: product.currency, isSold: product.soldAt !== null } }),
      ...(isOwner && ad && ad.endsAt > new Date() && { ad: { endsAt: ad.endsAt.toISOString() } }),
    };
    return [post.id, view];
  }));

  // The database gives the posts in any order, the list decides the right one.
  return postIds.flatMap((id) => views.get(id) ?? []);
}

/** One post for one viewer. A hidden post and a missing post give the same answer. */
export async function getPost(db: PrismaClient, viewerId: string, id: string): Promise<PostView> {
  const canView = await canViewPost(db, viewerId, id);
  const [post] = canView ? await toPostViews(db, viewerId, [id]) : [];
  if (!post) throw new AppError(404, 'NOT_FOUND');
  return post;
}

export async function createPost(db: PrismaClient, myId: string, { caption, mediaIds }: NewPost): Promise<PostView> {
  // A transaction: everything inside is saved together, or nothing after an error.
  const id = await db.$transaction(async (tx) => {
    await lockUser(tx, myId);
    const post = await tx.post.create({ data: { authorId: myId, caption }, select: { id: true } });
    await putFiles(tx, myId, post.id, mediaIds);
    await saveHashtags(tx, post.id, caption);
    return post.id;
  });
  return getPost(db, myId, id);
}

/** Changes only what was sent. `mediaIds` is the whole new list: a file that is not in it is removed. A product has its own rules. */
export async function editPost(db: PrismaClient, myId: string, id: string, { caption, mediaIds }: PostChanges): Promise<PostView> {
  const old = await checkOwner(db, myId, id);
  if (old.product) throw new AppError(404, 'NOT_FOUND');
  await db.$transaction(async (tx) => {
    await lockUser(tx, myId);
    const { count } = await tx.post.updateMany({ where: { id }, data: { caption, editedAt: new Date() } });
    if (count === 0) throw new AppError(404, 'NOT_FOUND'); // it was deleted a moment ago

    if (mediaIds) {
      await putFiles(tx, myId, id, mediaIds);
      await tx.media.deleteMany({ where: { postId: id, id: { notIn: mediaIds } } });
    }
    if (caption !== undefined) {
      await tx.postHashtag.deleteMany({ where: { postId: id } });
      await saveHashtags(tx, id, caption);
    }
  });
  return getPost(db, myId, id);
}

/** The database removes the files, comments, likes, saves and reposts itself (onDelete: Cascade). */
export async function deletePost(db: PrismaClient, myId: string, id: string): Promise<void> {
  await checkOwner(db, myId, id);
  await db.post.deleteMany({ where: { id, authorId: myId } });
}

/** Whoever cannot see the post gets 404, so nobody learns that it exists. */
async function checkOwner(db: PrismaClient, myId: string, id: string): Promise<PostView> {
  const post = await getPost(db, myId, id);
  if (!post.viewer.isOwner) throw new AppError(403, 'FORBIDDEN');
  return post;
}

/** The posts of a person for his profile: new first. */
export async function listPosts(db: PrismaClient, viewerId: string, typedName: string, { limit, after }: Page) {
  const username = usernameRule.safeParse(typedName).data;
  const author = username === undefined ? null : await db.user.findUnique({ where: { username }, select: { id: true } });
  if (!author) throw new AppError(404, 'NOT_FOUND');
  await refuseBlocked(db, viewerId, author.id);
  if (!(await canViewContent(db, viewerId, author.id))) throw new AppError(403, 'PRIVATE_ACCOUNT');

  const rows = await db.post.findMany({
    where: {
      authorId: author.id,
      ...onlyPosts,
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

/**
 * Other requests of the same user wait until we finish. Changing the avatar locks the same row,
 * so one file cannot become an avatar and a part of a post, a message or a comment at the same moment.
 */
export async function lockUser(tx: Prisma.TransactionClient, id: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${id} FOR UPDATE`;
}

/** Puts the files into the post in the order of the list. One bad file stops everything. */
export async function putFiles(
  tx: Prisma.TransactionClient, myId: string, postId: string, mediaIds: string[], kinds: MediaKind[] = ['IMAGE', 'VIDEO'],
): Promise<void> {
  // Lock my files, so that the cleaner of old files does not remove them now.
  await tx.$queryRaw`SELECT "id" FROM "Media" WHERE "id" = ANY(${mediaIds}) AND "ownerId" = ${myId} FOR UPDATE`;
  const goodFiles = await tx.media.count({
    where: {
      id: { in: mediaIds }, ownerId: myId, avatarOf: null, groupPhotoOf: null, messageId: null, commentId: null, story: null, kind: { in: kinds },
      OR: [{ postId: null }, { postId }],
    },
  });
  // We do not say which file is bad or why: nobody may learn about the files of others.
  if (goodFiles !== mediaIds.length) throw new AppError(400, 'VALIDATION_ERROR', { mediaIds: 'INVALID' });

  for (const [position, id] of mediaIds.entries()) {
    await tx.media.update({ where: { id }, data: { postId, position }, select: { id: true } });
  }
}

/** Keeps the hashtags in their own tables: the search needs them. */
async function saveHashtags(tx: Prisma.TransactionClient, postId: string, caption: string): Promise<void> {
  // Sorted: two posts that add the same new names in another order would block each other.
  const names = findHashtags(caption).sort();
  await tx.hashtag.createMany({ data: names.map((name) => ({ name })), skipDuplicates: true });
  const tags = await tx.hashtag.findMany({ where: { name: { in: names } }, select: { id: true } });
  await tx.postHashtag.createMany({ data: tags.map((tag) => ({ postId, hashtagId: tag.id })) });
}
