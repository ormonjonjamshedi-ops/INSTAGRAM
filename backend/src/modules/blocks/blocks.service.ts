// Blocking: two people stop seeing each other. What exactly is hidden, core/access decides.
import { AppError } from '../../core/errors.js';
import { mediaUrl } from '../../core/media-url.js';
import { makeCursor, type Page } from '../../core/page.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { tellChanged } from '../live/live.hub.js';

const pairKeyOf = (a: string, b: string) => [a, b].sort().join(':');

/** Blocks a person and ends the follows in both directions. The other person is not told. */
export async function blockPerson(db: PrismaClient, myId: string, targetId: string): Promise<void> {
  if (myId === targetId) throw new AppError(400, 'CANNOT_BLOCK_SELF');

  const talkId = await db.$transaction(async (tx) => {
    // A message or a follow of this very moment waits for us and then sees the block.
    // First the conversation, then the people: messages lock them in this order too.
    const [talk] = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Conversation" WHERE "pairKey" = ${pairKeyOf(myId, targetId)} FOR UPDATE`;
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" IN (${myId}, ${targetId}) ORDER BY "id" FOR NO KEY UPDATE`;

    // A person who has blocked me looks like a missing one. Another answer would tell me about the block.
    const target = await tx.user.findFirst({
      where: { id: targetId, blocked: { none: { blockedId: myId } } }, select: { id: true },
    });
    if (!target) throw new AppError(404, 'NOT_FOUND');

    await tx.block.createMany({ data: { blockerId: myId, blockedId: targetId }, skipDuplicates: true });
    await tx.follow.deleteMany({
      where: { OR: [{ followerId: myId, targetId }, { followerId: targetId, targetId: myId }] },
    });
    return talk?.id;
  });
  if (talkId) tellChanged(talkId, [myId, targetId]); // the open chats ask the server again
}

/** Takes back only my own block. The follows do not come back. */
export async function unblockPerson(db: PrismaClient, myId: string, targetId: string): Promise<void> {
  const { count } = await db.block.deleteMany({ where: { blockerId: myId, blockedId: targetId } });
  if (count === 0) return;
  const talk = await db.conversation.findUnique({ where: { pairKey: pairKeyOf(myId, targetId) }, select: { id: true } });
  if (talk) tellChanged(talk.id, [myId, targetId]);
}

/** The people I have blocked, new first. Who has blocked me is never shown. */
export async function listBlocked(db: PrismaClient, myId: string, { limit, after }: Page) {
  const rows = await db.block.findMany({
    where: {
      blockerId: myId,
      ...(after && { OR: [{ createdAt: { lt: after.date } }, { createdAt: after.date, blockedId: { lt: after.id } }] }),
    },
    orderBy: [{ createdAt: 'desc' }, { blockedId: 'desc' }],
    take: limit + 1, // one more row shows that there is a next part
    // Never add the email, the phone or the birthday here.
    select: { createdAt: true, blocked: { select: { id: true, username: true, fullName: true, avatarId: true } } },
  });
  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  return {
    items: shown.map(({ blocked: { avatarId, ...person } }) => ({ ...person, avatarUrl: mediaUrl(avatarId) })),
    nextCursor: rows.length > limit && last ? makeCursor({ date: last.createdAt, id: last.blocked.id }) : null,
  };
}
