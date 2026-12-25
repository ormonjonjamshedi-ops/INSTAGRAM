// Stories: publishing, showing, watching and deleting them. After 24 hours only the owner sees a story, in the archive.
import { canViewStory, notBlocked, oldestActive, refuseBlocked, visibleStories } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { mediaUrl } from '../../core/media-url.js';
import { makeCursor, type Page, type Place } from '../../core/page.js';
import { usernameRule } from '../../core/user-rules.js';
import { Prisma, type MediaKind, type PrismaClient } from '../../generated/prisma/client.js';

type UserCard = { id: string; username: string; fullName: string; avatarUrl: string | null };
export type StoryView = {
  id: string;
  media: { id: string; kind: MediaKind; url: string; width: number; height: number };
  createdAt: string;
  isSeen: boolean; // my own story is always "seen"
  isLiked: boolean; // by me
  viewCount: number | null; // only for the owner
};
/** A story outside its row, for example in a message. */
export type LoneStory = StoryView & { author: UserCard };
export type StoryGroup = { author: UserCard; isMe: boolean; hasUnseen: boolean; stories: StoryView[] };

const notFound = () => new AppError(404, 'NOT_FOUND');

// Never add the email, the phone or the birthday here.
const cardFields = { id: true, username: true, fullName: true, avatarId: true } satisfies Prisma.UserSelect;
const toCard = ({ avatarId, ...person }: Omit<UserCard, 'avatarUrl'> & { avatarId: string | null }): UserCard =>
  ({ ...person, avatarUrl: mediaUrl(avatarId) });

const storyFields = (viewerId: string) => ({
  id: true, createdAt: true, authorId: true,
  media: { select: { id: true, kind: true, width: true, height: true } },
  views: { where: { userId: viewerId }, select: { likedAt: true } }, // have I seen it, do I like it?
  _count: { select: { views: { where: { user: notBlocked(viewerId) } } } },
}) satisfies Prisma.StorySelect;
type StoryRow = Prisma.StoryGetPayload<{ select: ReturnType<typeof storyFields> }>;

function toView(viewerId: string, { id, createdAt, authorId, media, views, _count }: StoryRow): StoryView {
  const isMine = authorId === viewerId;
  return {
    id,
    media: { ...media, url: `/api/media/${media.id}` },
    createdAt: createdAt.toISOString(),
    isSeen: isMine || views.length > 0,
    isLiked: views.some(({ likedAt }) => likedAt !== null),
    viewCount: isMine ? _count.views : null,
  };
}

export async function createStory(db: PrismaClient, myId: string, mediaId: string): Promise<StoryView> {
  const story = await db.$transaction(async (tx) => {
    // Posts and avatars lock the same row, so one file cannot be taken twice at the same moment.
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${myId} FOR UPDATE`;
    // And the cleaner of old files must not remove this one now.
    await tx.$queryRaw`SELECT "id" FROM "Media" WHERE "id" = ${mediaId} AND "ownerId" = ${myId} FOR UPDATE`;
    const file = await tx.media.findFirst({
      where: { id: mediaId, ownerId: myId, postId: null, messageId: null, commentId: null, avatarOf: null, groupPhotoOf: null, story: null, kind: { not: 'AUDIO' } },
      select: { id: true },
    });
    // We do not say why the file is bad: nobody may learn about the files of others.
    if (!file) throw new AppError(400, 'VALIDATION_ERROR', { mediaId: 'INVALID' });
    return tx.story.create({ data: { authorId: myId, mediaId }, select: storyFields(myId) });
  });
  return toView(myId, story);
}

/** The row above the feed: I first, then the people I follow. Unseen stories first, then the newest. */
export async function listRow(db: PrismaClient, myId: string): Promise<StoryGroup[]> {
  const groups = await findGroups(db, myId, {
    OR: [{ id: myId }, { followers: { some: { followerId: myId, status: 'ACCEPTED' } } }],
  });
  const newest = (group: StoryGroup) => group.stories.at(-1)!.createdAt;
  return groups.sort((a, b) =>
    Number(b.isMe) - Number(a.isMe) || Number(b.hasUnseen) - Number(a.hasUnseen) || newest(b).localeCompare(newest(a)));
}

/** The active stories of one person. null: there are none, or I may not know about them. */
export async function getStoriesOf(db: PrismaClient, viewerId: string, typedName: string): Promise<StoryGroup | null> {
  const username = usernameRule.safeParse(typedName).data;
  const author = username === undefined ? null : await db.user.findUnique({ where: { username }, select: { id: true } });
  if (!author) throw notFound();
  await refuseBlocked(db, viewerId, author.id);
  const [group] = await findGroups(db, viewerId, { id: author.id });
  return group ?? null;
}

/** The active stories that I may see, old first, one group for every author. */
async function findGroups(db: PrismaClient, viewerId: string, author: Prisma.UserWhereInput): Promise<StoryGroup[]> {
  const now = new Date();
  const rows = await db.story.findMany({
    where: { AND: [{ author, createdAt: { gt: oldestActive(now) } }, visibleStories(viewerId, now)] },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { ...storyFields(viewerId), author: { select: cardFields } },
  });

  const groups = new Map<string, StoryGroup>();
  for (const { author: person, ...row } of rows) {
    const group = groups.get(person.id) ?? { author: toCard(person), isMe: person.id === viewerId, hasUnseen: false, stories: [] };
    const story = toView(viewerId, row);
    group.stories.push(story);
    group.hasUnseen ||= !story.isSeen;
    groups.set(person.id, group);
  }
  return [...groups.values()];
}

/** My stories that are older than 24 hours: new first. */
export async function listArchive(db: PrismaClient, myId: string, { limit, after }: Page) {
  const rows = await db.story.findMany({
    where: {
      authorId: myId,
      createdAt: { lte: oldestActive() },
      ...(after && { OR: [{ createdAt: { lt: after.date } }, { createdAt: after.date, id: { lt: after.id } }] }),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1, // one more row shows that there is a next part
    select: storyFields(myId),
  });
  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  return {
    items: shown.map((row) => toView(myId, row)),
    nextCursor: cursorAfter(rows.length > limit, last && { date: last.createdAt, id: last.id }),
  };
}

/** Remembers that I have seen the story. My own story does not count. */
export async function watchStory(db: PrismaClient, myId: string, storyId: string): Promise<void> {
  if (!(await canViewStory(db, myId, storyId))) throw notFound();
  if (await isOwner(db, myId, storyId)) return;
  try {
    // skipDuplicates: one person counts once.
    await db.storyView.createMany({ data: { storyId, userId: myId }, skipDuplicates: true });
  } catch (error) {
    // P2003: the owner has deleted the story right after our check.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') throw notFound();
    throw error;
  }
}

/** My like on the story of another person. Who likes a story has also seen it. */
export async function likeStory(db: PrismaClient, myId: string, storyId: string, isLiked: boolean): Promise<void> {
  if (await isOwner(db, myId, storyId)) throw new AppError(403, 'FORBIDDEN');
  await watchStory(db, myId, storyId);
  // The second press on the same button changes nothing.
  await db.storyView.updateMany({
    where: { storyId, userId: myId, likedAt: isLiked ? null : { not: null } },
    data: { likedAt: isLiked ? new Date() : null },
  });
}

/** Those of these stories that the viewer may see right now. */
export async function findStories(db: PrismaClient, viewerId: string, ids: string[]): Promise<Map<string, LoneStory>> {
  if (ids.length === 0) return new Map();
  const rows = await db.story.findMany({
    where: { AND: [{ id: { in: ids } }, visibleStories(viewerId)] },
    select: { ...storyFields(viewerId), author: { select: cardFields } },
  });
  return new Map(rows.map(({ author, ...row }) => [row.id, { ...toView(viewerId, row), author: toCard(author) }]));
}

/** Who has seen my story and who likes it: the last one first. For others this list does not exist. */
export async function listViewers(db: PrismaClient, myId: string, storyId: string, { limit, after }: Page) {
  if (!(await isOwner(db, myId, storyId))) throw notFound();
  const rows = await db.storyView.findMany({
    where: {
      storyId,
      user: notBlocked(myId),
      ...(after && { OR: [{ createdAt: { lt: after.date } }, { createdAt: after.date, userId: { lt: after.id } }] }),
    },
    orderBy: [{ createdAt: 'desc' }, { userId: 'desc' }],
    take: limit + 1,
    select: { createdAt: true, likedAt: true, user: { select: cardFields } },
  });
  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  return {
    items: shown.map(({ user, likedAt }) => ({ ...toCard(user), hasLiked: likedAt !== null })),
    nextCursor: cursorAfter(rows.length > limit, last && { date: last.createdAt, id: last.user.id }),
  };
}

/** We delete the file, and the database removes the story and its views together with it (onDelete: Cascade). */
export async function deleteStory(db: PrismaClient, myId: string, storyId: string): Promise<void> {
  const { count } = await db.media.deleteMany({ where: { story: { id: storyId, authorId: myId } } });
  if (count === 0) throw notFound();
}

const isOwner = async (db: PrismaClient, myId: string, storyId: string) =>
  (await db.story.count({ where: { id: storyId, authorId: myId } })) > 0;

const cursorAfter = (hasMore: boolean, last: Place | undefined) => (hasMore && last ? makeCursor(last) : null);
