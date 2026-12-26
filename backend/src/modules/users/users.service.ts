// What a user can do with his own account, and what others see of it.
import { canViewContent, onlyPosts } from '../../core/access.js';
import { meFields, toMe, type Me } from '../../core/auth.js';
import { AppError } from '../../core/errors.js';
import { mediaUrl } from '../../core/media-url.js';
import { isPasswordRight } from '../../core/password.js';
import { refuseTaken, usernameRule } from '../../core/user-rules.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { followStateOf } from '../follows/follows.service.js';

type Changes = {
  fullName?: string; username?: string; phone?: string; bio?: string; birthDate?: string | null; phoneVisible?: boolean;
};

export async function editMe(db: PrismaClient, id: string, { birthDate, ...rest }: Changes): Promise<Me> {
  // undefined = do not touch, null = remove
  const data = { ...rest, birthDate: birthDate ? new Date(birthDate) : birthDate };
  await refuseTaken(db, rest, id);
  try {
    return toMe(await db.user.update({ where: { id }, data, select: meFields }));
  } catch (error) {
    // Someone could take the same name a moment ago. Then this check stops the request.
    await refuseTaken(db, rest, id);
    throw error;
  }
}

/** Puts a new photo, or removes it when mediaId is null. The old file is not needed any more. */
export async function setAvatar(db: PrismaClient, id: string, mediaId: string | null): Promise<Me> {
  return db.$transaction(async (tx) => {
    // FOR UPDATE: two requests of one user wait for each other, so no old file is forgotten.
    const [user] = await tx.$queryRaw<{ avatarId: string | null }[]>`SELECT "avatarId" FROM "User" WHERE "id" = ${id} FOR UPDATE`;
    if (mediaId) {
      const file = await tx.media.findFirst({
        where: { id: mediaId, ownerId: id, postId: null, messageId: null, commentId: null, groupPhotoOf: null, story: null, kind: 'IMAGE' },
        select: { id: true },
      });
      if (!file) throw new AppError(404, 'NOT_FOUND');
    }

    const me = await tx.user.update({ where: { id }, data: { avatarId: mediaId }, select: meFields });
    const old = user?.avatarId;
    if (old && old !== mediaId) await tx.media.deleteMany({ where: { id: old } });
    return toMe(me);
  });
}

/**
 * The database removes the posts, comments, likes and all the rest itself (onDelete: Cascade).
 * Only the messages and the photo of a group stay: the others still see them.
 */
export async function deleteMe(db: PrismaClient, id: string, password: string): Promise<void> {
  const { passwordHash } = await db.user.findUniqueOrThrow({ where: { id }, select: { passwordHash: true } });
  if (!(await isPasswordRight(password, passwordHash))) {
    throw new AppError(400, 'VALIDATION_ERROR', { password: 'WRONG_PASSWORD' });
  }
  await db.$transaction(async (tx) => {
    // Lock my conversations: if the other person leaves at the same moment, one of us waits.
    const mine = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Conversation"
      WHERE "id" IN (SELECT "conversationId" FROM "ConversationMember" WHERE "userId" = ${id})
      ORDER BY "id" FOR UPDATE`;
    await tx.media.updateMany({ where: { ownerId: id, OR: [{ messageId: { not: null } }, { groupPhotoOf: { isNot: null } }] }, data: { ownerId: null } });
    await tx.user.deleteMany({ where: { id } });
    // Nobody is left in these conversations.
    await tx.conversation.deleteMany({ where: { id: { in: mine.map((row) => row.id) }, members: { none: {} } } });
  });
}

/** The profile as `viewerId` sees it. Never add the email or the birthday here. */
export async function getProfile(db: PrismaClient, viewerId: string, typedName: string) {
  const username = usernameRule.safeParse(typedName).data;
  const user = username === undefined ? null : await db.user.findUnique({
    where: { username },
    select: {
      id: true, username: true, fullName: true, bio: true, avatarId: true, phone: true, phoneVisible: true, isPrivate: true, isSeller: true,
      blocked: { where: { blockedId: viewerId }, select: { blockedId: true } }, // has he blocked me?
      blockedBy: { where: { blockerId: viewerId }, select: { blockerId: true } }, // have I blocked him?
      followers: { where: { followerId: viewerId }, select: { status: true } }, // моя подписка на этого человека
      _count: {
        select: { posts: { where: onlyPosts }, followers: { where: { status: 'ACCEPTED' } }, following: { where: { status: 'ACCEPTED' } } },
      },
    },
  });
  if (!user) throw new AppError(404, 'NOT_FOUND');

  const { avatarId, phone, phoneVisible, followers, _count: counts, blocked, blockedBy, ...open } = user;
  if (blocked.length > 0) throw new AppError(404, 'NOT_FOUND'); // the same as for a missing person
  if (blockedBy.length > 0) {
    // Only what the button "Unblock" needs.
    return {
      ...open, bio: '', isPrivate: false, isSeller: false, avatarUrl: mediaUrl(avatarId), phone: null, counts: { posts: 0, followers: 0, following: 0 },
      isMe: false, followState: 'none' as const, canViewContent: false, isBlocked: true,
    };
  }
  const canView = await canViewContent(db, viewerId, user.id);
  return {
    ...open,
    avatarUrl: mediaUrl(avatarId),
    phone: phoneVisible && canView ? phone : null,
    counts,
    isMe: viewerId === user.id,
    followState: followStateOf({ isPrivate: user.isPrivate, followers }),
    canViewContent: canView,
    isBlocked: false,
  };
}
