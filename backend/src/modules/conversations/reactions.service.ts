// Reactions: one person puts one emoji on a message.
import { AppError } from '../../core/errors.js';
import type { ConversationMember, Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { tellChanged } from '../live/live.hub.js';
import { lockMembers, visibleTo, whoHears } from './members.js';

/** Puts my emoji on the message. The new one takes the place of the old one. */
export async function setReaction(db: PrismaClient, myId: string, messageId: string, emoji: string): Promise<void> {
  await change(db, myId, messageId, async (tx, me) => {
    // Accepting comes first, or the sender would learn that his request was read.
    if (me.state !== 'MAIN') throw new AppError(403, 'NOT_ACCEPTED');
    const key = { messageId, userId: myId };
    await tx.messageReaction.upsert({ where: { messageId_userId: key }, create: { ...key, emoji }, update: { emoji } });
  });
}

/** Doing it twice is not an error: the first answer could be lost. */
export async function removeReaction(db: PrismaClient, myId: string, messageId: string): Promise<void> {
  await change(db, myId, messageId, async (tx) => {
    await tx.messageReaction.deleteMany({ where: { messageId, userId: myId } });
  });
}

type Tx = Prisma.TransactionClient;

/** Only for a message that I see. A stranger, a blocked person and a missing message get the same 404. */
async function change(db: PrismaClient, myId: string, messageId: string, write: (tx: Tx, me: ConversationMember) => Promise<void>) {
  const message = await db.message.findUnique({ where: { id: messageId }, select: { conversationId: true, number: true, kind: true } });
  if (!message) throw new AppError(404, 'NOT_FOUND');

  const readers = await db.$transaction(async (tx) => {
    const { me, others } = await lockMembers(tx, myId, message.conversationId);
    const canSee = await tx.message.count({ where: { AND: [{ id: messageId }, visibleTo(me)] } });
    if (canSee === 0) throw new AppError(404, 'NOT_FOUND');
    if (message.kind === 'EVENT') throw new AppError(403, 'FORBIDDEN'); // a line about the group is not a message of a person
    await write(tx, me);
    return whoHears(message.number, myId, others);
  });
  tellChanged(message.conversationId, readers);
}
