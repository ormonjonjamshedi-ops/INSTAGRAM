// Лента: сначала посты и репосты моего круга, потом посты открытых аккаунтов. Каждый пост один раз.
import { notBlocked, onlyPosts, visiblePosts } from '../../core/access.js';
import { mediaUrl } from '../../core/media-url.js';
import type { Place } from '../../core/page.js';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { toPostViews, type PostView } from '../posts/posts.service.js';
import { makeFeedCursor, type FeedPage, type Section } from './feed.schema.js';

type Row = Place & { section: Section; isRepost: boolean }; // id: всегда id поста
type FeedItem = { key: string; section: Section; repostedBy: PostView['author'] | null; post: PostView };

/** Мой круг: я и те, кто принял мою подписку. */
const circleOf = (myId: string): Prisma.UserWhereInput => ({
  OR: [{ id: myId }, { followers: { some: { followerId: myId, status: 'ACCEPTED' } } }],
});

export async function listFeed(db: PrismaClient, myId: string, { limit, section, after }: FeedPage) {
  const wanted = limit + 1; // лишняя строка показывает, что есть продолжение
  const rows = section === 'following' ? await followingRows(db, myId, after, wanted) : [];
  if (rows.length < wanted) {
    const start = section === 'suggested' ? after : null;
    rows.push(...(await suggestedRows(db, myId, start, wanted - rows.length)));
  }

  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  return {
    items: await toFeedItems(db, myId, shown),
    nextCursor: rows.length > limit && last ? makeFeedCursor(last.section, last) : null,
  };
}

async function followingRows(db: PrismaClient, myId: string, after: Place | null, take: number): Promise<Row[]> {
  const circle = circleOf(myId);
  const [posts, reposts] = await Promise.all([
    db.post.findMany({
      where: { author: circle, ...onlyPosts, ...olderThan(after) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take,
      select: { id: true, createdAt: true },
    }),
    // Одна строка на пост, время: самый новый репост. Пост автора из круга уже есть в первом списке.
    db.repost.groupBy({
      by: ['postId'],
      where: { user: circle, post: { AND: [{ author: { NOT: circle } }, visiblePosts(myId)] } },
      _max: { createdAt: true },
      ...(after && {
        having: { OR: [{ createdAt: { _max: { lt: after.date } } }, { createdAt: { _max: { equals: after.date } }, postId: { lt: after.id } }] },
      }),
      orderBy: [{ _max: { createdAt: 'desc' } }, { postId: 'desc' }],
      take,
    }),
  ]);

  const rows: Row[] = [
    ...posts.map((post) => ({ id: post.id, date: post.createdAt, section: 'following' as const, isRepost: false })),
    ...reposts.map((repost) => ({ id: repost.postId, date: repost._max.createdAt!, section: 'following' as const, isRepost: true })),
  ];
  return rows.sort(newestFirst).slice(0, take);
}

async function suggestedRows(db: PrismaClient, myId: string, after: Place | null, take: number): Promise<Row[]> {
  const circle = circleOf(myId);
  const posts = await db.post.findMany({
    where: {
      author: { ...notBlocked(myId), isPrivate: false, NOT: circle },
      ...onlyPosts,
      reposts: { none: { user: circle } }, // такой пост уже был выше как репост
      ...olderThan(after),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take,
    select: { id: true, createdAt: true },
  });
  return posts.map((post) => ({ id: post.id, date: post.createdAt, section: 'suggested', isRepost: false }));
}

const olderThan = (after: Place | null): Prisma.PostWhereInput =>
  after ? { OR: [{ createdAt: { lt: after.date } }, { createdAt: after.date, id: { lt: after.id } }] } : {};

const newestFirst = (a: Place, b: Place) => b.date.getTime() - a.date.getTime() || (a.id < b.id ? 1 : -1);

async function toFeedItems(db: PrismaClient, myId: string, rows: Row[]): Promise<FeedItem[]> {
  const [views, reposters] = await Promise.all([
    toPostViews(db, myId, rows.map((row) => row.id)),
    findReposters(db, myId, rows.filter((row) => row.isRepost).map((row) => row.id)),
  ]);
  const posts = new Map(views.map((post) => [post.id, post]));

  return rows.flatMap(({ id, section }) => {
    const post = posts.get(id);
    return post ? [{ key: id, section, repostedBy: reposters.get(id) ?? null, post }] : []; // пост могли удалить только что
  });
}

/** Кто из моего круга сделал репост последним. */
async function findReposters(db: PrismaClient, myId: string, postIds: string[]): Promise<Map<string, PostView['author']>> {
  const reposts = await db.repost.findMany({
    where: { postId: { in: postIds }, user: circleOf(myId) },
    orderBy: { createdAt: 'desc' },
    distinct: ['postId'],
    // Никогда не добавляйте сюда email, телефон или день рождения.
    select: { postId: true, user: { select: { id: true, username: true, fullName: true, avatarId: true } } },
  });
  return new Map(reposts.map(({ postId, user: { avatarId, ...person } }) => [postId, { ...person, avatarUrl: mediaUrl(avatarId) }]));
}
