// Posts: how a post looks for the site.
import { mediaUrl } from '../../core/media-url.js';
import type { MediaKind, PrismaClient } from '../../generated/prisma/client.js';
import { findHashtags } from './hashtags.js';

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
      _count: { select: { likes: true, comments: true, reposts: true } },
    },
  });

  const views = new Map(rows.map(({ author, media, likes, saves, reposts, _count, ...post }) => {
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
        canRepost: !isOwner && !isPrivate,
        isOwner,
      },
    };
    return [post.id, view];
  }));

  // The database gives the posts in any order, the list decides the right one.
  return postIds.flatMap((id) => views.get(id) ?? []);
}
