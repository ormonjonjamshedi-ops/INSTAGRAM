// Search: people, hashtags, the posts of a hashtag, and the popular posts (Explore).
import { blockedWith, onlyPosts, openTo } from '../../core/access.js';
import { mediaUrl } from '../../core/media-url.js';
import { makeCursor, type Page } from '../../core/page.js';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';
import { followStateOf } from '../follows/follows.service.js';
import { toPostViews } from '../posts/posts.service.js';
import { makePeopleCursor, type PeoplePage, type PeoplePlace } from './search.schema.js';

const MAX_TAGS = 10;
const MAX_EXPLORE = 30;

/** Finds the text in any place of the username or the name. A private account is found too (R-065). */
export async function findPeople(db: PrismaClient, myId: string, text: string, { limit, after }: PeoplePage) {
  // Our own SQL and not `contains` of Prisma, for two reasons:
  // the database does not know that "Ҷ" and "ҷ" are one letter, only the collation "und-x-icu" does;
  // and `contains` reads "_" as "any letter", but a username may have it. strpos has no special letters.
  // ${...} never becomes a part of the SQL: Prisma sends the values separately.
  const { group, username } = after ?? { group: 0, username: '' };
  const rows = await db.$queryRaw<(PeoplePlace & { id: string })[]>`
    WITH wanted AS (SELECT lower(${text}::text COLLATE "und-x-icu") AS "text"),
    found AS (
      SELECT "id", "username" COLLATE "C" AS "username",
        CASE WHEN starts_with("username", wanted."text") THEN 0 ELSE 1 END AS "group"
      FROM "User", wanted
      WHERE (strpos("username", wanted."text") > 0
          OR strpos(lower(normalize("fullName", NFC) COLLATE "und-x-icu"), wanted."text") > 0)
        AND NOT ${blockedWith(myId, Prisma.sql`"User"."id"`)}
    )
    SELECT "id", "username", "group" FROM found
    WHERE ("group", "username") > (${group}::int, ${username}::text)
    ORDER BY "group", "username" LIMIT ${limit + 1}`; // one more row shows that there is a next part

  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  return { items: await toPeople(db, myId, shown.map((row) => row.id)), nextCursor: rows.length > limit && last ? makePeopleCursor(last) : null };
}

/** The cards of people in the order of the ids. */
async function toPeople(db: PrismaClient, myId: string, ids: string[]) {
  const users = await db.user.findMany({
    where: { id: { in: ids } },
    // Never add the email, the phone or the birthday here.
    select: {
      id: true, username: true, fullName: true, avatarId: true, isPrivate: true,
      followers: { where: { followerId: myId }, select: { status: true } }, // do I follow this person?
    },
  });
  const cards = new Map(users.map((user) => [user.id, {
    id: user.id, username: user.username, fullName: user.fullName, avatarUrl: mediaUrl(user.avatarId), followState: followStateOf(user),
  }]));
  return ids.flatMap((id) => cards.get(id) ?? []);
}

/** The posts that search may show me. A save or a repost does not help here, unlike in visiblePosts (R-065). */
const foundBy = (myId: string): Prisma.PostWhereInput => ({ author: openTo(myId), ...onlyPosts });

/** Hashtags that start with the text. The number counts only the posts I may see, and a tag without them is not shown. */
export async function findTags(db: PrismaClient, myId: string, text: string) {
  const mine = { post: foundBy(myId) };
  const tags = await db.hashtag.findMany({
    where: { name: { startsWith: text.replace(/[\\%_]/g, '\\$&') }, posts: { some: mine } }, // "\_" is a simple "_"
    orderBy: { name: 'asc' }, // so the same name is the first one
    take: MAX_TAGS,
    select: { name: true, _count: { select: { posts: { where: mine } } } },
  });
  return { items: tags.map(({ name, _count }) => ({ name, posts: _count.posts })) };
}

/** The newest posts first. A missing hashtag and a tag with only hidden posts give the same empty list. */
export async function listTagPosts(db: PrismaClient, myId: string, name: string, { limit, after }: Page) {
  const rows = await db.post.findMany({
    where: {
      AND: [
        foundBy(myId),
        { hashtags: { some: { hashtag: { name } } } },
        after ? { OR: [{ createdAt: { lt: after.date } }, { createdAt: after.date, id: { lt: after.id } }] } : {},
      ],
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    select: { id: true, createdAt: true },
  });
  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  return {
    items: await toPostViews(db, myId, shown.map((row) => row.id)),
    nextCursor: rows.length > limit && last ? makeCursor({ date: last.createdAt, id: last.id }) : null,
  };
}

/** The posts of open accounts with the most likes and comments. There is no next part: every like changes the order. */
export async function listExplore(db: PrismaClient, myId: string) {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT "Post"."id" FROM "Post" JOIN "User" ON "User"."id" = "Post"."authorId"
    WHERE NOT "User"."isPrivate" AND NOT ${blockedWith(myId, Prisma.sql`"User"."id"`)}
      AND NOT EXISTS (SELECT 1 FROM "Product" WHERE "postId" = "Post"."id")
    ORDER BY (SELECT count(*) FROM "PostLike" WHERE "postId" = "Post"."id")
           + (SELECT count(*) FROM "Comment" WHERE "postId" = "Post"."id") DESC,
      "Post"."createdAt" DESC, "Post"."id" DESC
    LIMIT ${MAX_EXPLORE}`;
  return { items: await toPostViews(db, myId, rows.map((row) => row.id)), nextCursor: null };
}
