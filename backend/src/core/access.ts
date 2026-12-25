// Who may see what. Every module asks here and does not write its own check.
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';

/** The people whose posts I see: I myself, every open account, and private accounts that accepted me. */
export const openTo = (viewerId: string): Prisma.UserWhereInput => ({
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
  OR: [
    { author: openTo(viewerId) },
    // I saved it before the account became private (R-024).
    { saves: { some: { userId: viewerId, keepVisible: true } } },
    repostedFor(viewerId),
  ],
});

/** May I see this post? A missing post is also false: a stranger does not learn that a hidden post exists. */
export async function canViewPost(db: PrismaClient, viewerId: string, postId: string): Promise<boolean> {
  const post = await db.post.findFirst({ where: { AND: [{ id: postId }, visiblePosts(viewerId)] }, select: { id: true } });
  return post !== null;
}

/** May I see this message? Only the two people of the conversation, and not what was hidden after "decline". */
export async function canViewMessage(db: PrismaClient, viewerId: string, messageId: string): Promise<boolean> {
  const message = await db.message.findUnique({
    where: { id: messageId },
    select: { number: true, conversation: { select: { members: { where: { userId: viewerId }, select: { hiddenUpTo: true } } } } },
  });
  const me = message?.conversation.members[0];
  return me !== undefined && message!.number > me.hiddenUpTo;
}

/**
 * May I like this post and comment on it? This is not the same as canViewPost:
 * a post that I see only because I saved it stays read-only (R-024). A repost gives the full right.
 */
export async function canReactToPost(db: PrismaClient, viewerId: string, postId: string): Promise<boolean> {
  const post = await db.post.findFirst({
    where: { id: postId, OR: [{ author: openTo(viewerId) }, repostedFor(viewerId)] },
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
