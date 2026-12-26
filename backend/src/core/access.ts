// Who may see what. Every module asks here and does not write its own check.
import { Prisma, type PrismaClient } from '../generated/prisma/client.js';
import { AppError } from './errors.js';

/**
 * The people between whom and me there is no block, in both directions (R-070).
 * openTo has it already. A list that does not use openTo adds it itself.
 */
export const notBlocked = (viewerId: string): Prisma.UserWhereInput => ({
  blocked: { none: { blockedId: viewerId } }, // he has not blocked me
  blockedBy: { none: { blockerId: viewerId } }, // I have not blocked him
});

/** The same rule turned around, for our own SQL. `column` holds the id of the other person. */
export const blockedWith = (viewerId: string, column: Prisma.Sql) => Prisma.sql`EXISTS (
  SELECT 1 FROM "Block" WHERE ("blockerId" = ${viewerId} AND "blockedId" = ${column}) OR ("blockedId" = ${viewerId} AND "blockerId" = ${column}))`;

/** With a block the page of the other person looks missing. A private account answers 403, and that would tell that it exists. */
export async function refuseBlocked(db: PrismaClient, viewerId: string, ownerId: string): Promise<void> {
  const count = await db.user.count({ where: { AND: [{ id: ownerId }, notBlocked(viewerId)] } });
  if (count === 0) throw new AppError(404, 'NOT_FOUND');
}

/** The people whose posts I see: I myself, every open account, and private accounts that accepted me. */
export const openTo = (viewerId: string): Prisma.UserWhereInput => ({
  ...notBlocked(viewerId),
  OR: [{ id: viewerId }, { isPrivate: false }, { followers: { some: { followerId: viewerId, status: 'ACCEPTED' } } }],
});

/** Posts, lists and the phone: the owner, everybody for an open account, accepted followers for a private one. */
export async function canViewContent(db: PrismaClient, viewerId: string, ownerId: string): Promise<boolean> {
  const owner = await db.user.findFirst({ where: { AND: [{ id: ownerId }, openTo(viewerId)] }, select: { id: true } });
  return owner !== null;
}

/** Someone whose content I see has reposted the post. A repost is always older than the closing of the account (R-024). */
const repostedFor = (viewerId: string): Prisma.PostWhereInput => ({ reposts: { some: { user: openTo(viewerId) } } });

/** The posts I may see, as a condition for the database. A list uses it to get full pages. */
export const visiblePosts = (viewerId: string): Prisma.PostWhereInput => ({
  author: notBlocked(viewerId), // a save and a repost do not help against a block
  OR: [
    { author: openTo(viewerId) },
    // I saved it before the account became private (R-024).
    { saves: { some: { userId: viewerId, keepVisible: true } } },
    repostedFor(viewerId),
  ],
});

/** A list of usual posts. A product of the shop has its own places: the profile and the feed (034). */
export const onlyPosts = { product: { is: null } } satisfies Prisma.PostWhereInput;

/** May I see this post? A missing post is also false: a stranger does not learn that a hidden post exists. */
export async function canViewPost(db: PrismaClient, viewerId: string, postId: string): Promise<boolean> {
  const post = await db.post.findFirst({ where: { AND: [{ id: postId }, visiblePosts(viewerId)] }, select: { id: true } });
  return post !== null;
}

/** The comments I may see under a post that I see. A reply goes away together with the comment above it (R-071). */
export const visibleComments = (viewerId: string): Prisma.CommentWhereInput => ({
  author: notBlocked(viewerId),
  OR: [{ parentId: null }, { parent: { author: notBlocked(viewerId) } }],
});

/** May I see this comment? Both the comment and its post must be open to me. */
export async function canViewComment(db: PrismaClient, viewerId: string, commentId: string): Promise<boolean> {
  const count = await db.comment.count({ where: { AND: [{ id: commentId, post: visiblePosts(viewerId) }, visibleComments(viewerId)] } });
  return count > 0;
}

/** The conversations I may open: a block hides the talk of two people with everything inside. A group stays (Q-172). */
export const openTalks = (viewerId: string): Prisma.ConversationWhereInput =>
  ({ OR: [{ isGroup: true }, { members: { every: { user: notBlocked(viewerId) } } }] });

/** In a group a block hides the messages of the other person and the lines about him. A deleted account has no id. */
export const unblockedMessages = (viewerId: string): Prisma.MessageWhereInput => ({
  AND: [
    { OR: [{ senderId: null }, { sender: notBlocked(viewerId) }] },
    { OR: [{ targetId: null }, { target: notBlocked(viewerId) }] },
  ],
});

/**
 * A member does not see the messages up to this number. `hiddenUpTo`: what was hidden after "decline" or was written
 * before he came to the group. `clearedUpTo`: what he has deleted from his list himself.
 */
export const hiddenFor = (member: { hiddenUpTo: number; clearedUpTo: number }): number => Math.max(member.hiddenUpTo, member.clearedUpTo);

/** May I see this message? Only a member, and only what is not hidden for him. */
export async function canViewMessage(db: Prisma.TransactionClient, viewerId: string, messageId: string): Promise<boolean> {
  const message = await db.message.findFirst({
    where: { AND: [{ id: messageId, conversation: openTalks(viewerId) }, unblockedMessages(viewerId)] },
    select: { number: true, conversation: { select: { members: { where: { userId: viewerId }, select: { hiddenUpTo: true, clearedUpTo: true } } } } },
  });
  const me = message?.conversation.members[0];
  return me !== undefined && message!.number > hiddenFor(me);
}

/**
 * May I like this post and comment on it? This is not the same as canViewPost:
 * a post that I see only because I saved it stays read-only (R-024). A repost gives the full right.
 */
export async function canReactToPost(db: PrismaClient, viewerId: string, postId: string): Promise<boolean> {
  const post = await db.post.findFirst({
    where: { id: postId, author: notBlocked(viewerId), OR: [{ author: openTo(viewerId) }, repostedFor(viewerId)] },
    select: { id: true },
  });
  return post !== null;
}

const STORY_LIFE = 24 * 60 * 60 * 1000;
/** A story that was published after this moment is still active. */
export const oldestActive = (now = new Date()) => new Date(now.getTime() - STORY_LIFE);

/** The stories I may see: my own ones always, the active ones of those whose content I see (R-052, R-054). */
export const visibleStories = (viewerId: string, now = new Date()): Prisma.StoryWhereInput => ({
  OR: [{ authorId: viewerId }, { createdAt: { gt: oldestActive(now) }, author: openTo(viewerId) }],
});

/** May I see this story and its file? A hidden, an old and a missing story are all false. */
export async function canViewStory(db: PrismaClient, viewerId: string, storyId: string, now = new Date()): Promise<boolean> {
  const story = await db.story.findFirst({ where: { AND: [{ id: storyId }, visibleStories(viewerId, now)] }, select: { id: true } });
  return story !== null;
}
