// Messages: writing, showing and deleting them.
import { AppError } from '../../core/errors.js';
import type { MessageKind, Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { tellChanged } from '../live/live.hub.js';
import type { NewMessage } from './conversations.schema.js';
import { lockMembers, moveToMain, visibleTo, whoHears, writingOf } from './members.js';

const PAGE_SIZE = 20;

export type MessageView = {
  id: string;
  number: number; // a newer message has a bigger number
  isMine: boolean;
  createdAt: string;
  kind: MessageKind;
  text: string | null;
  file: null;
  post: null;
};

/**
 * Turns the ids of messages into what the site shows, in the same order. A missing message is left out.
 * It does NOT check rights: give it only messages that the viewer may see.
 */
export async function toMessageViews(db: PrismaClient, viewerId: string, ids: string[]): Promise<MessageView[]> {
  const rows = await db.message.findMany({
    where: { id: { in: ids } },
    select: { id: true, number: true, senderId: true, createdAt: true, kind: true, text: true },
  });
  const views = new Map(rows.map(({ senderId, createdAt, ...message }) => [message.id, {
    ...message, isMine: senderId === viewerId, createdAt: createdAt.toISOString(), file: null, post: null,
  }]));
  return ids.flatMap((id) => views.get(id) ?? []);
}

/** The messages of a conversation, new first. */
export async function listMessages(db: PrismaClient, myId: string, conversationId: string, before?: number) {
  const me = await db.conversationMember.findUnique({ where: { conversationId_userId: { conversationId, userId: myId } } });
  if (!me) throw new AppError(404, 'NOT_FOUND');

  const rows = await db.message.findMany({
    where: { AND: [visibleTo(me), { number: { lt: before } }] },
    orderBy: { number: 'desc' },
    take: PAGE_SIZE + 1, // one more row shows that there is a next part
    select: { id: true, number: true },
  });
  const shown = rows.slice(0, PAGE_SIZE);
  return {
    items: await toMessageViews(db, myId, shown.map((row) => row.id)),
    nextCursor: rows.length > PAGE_SIZE ? String(shown.at(-1)?.number) : null,
  };
}

export async function sendMessage(db: PrismaClient, myId: string, conversationId: string, message: NewMessage): Promise<MessageView> {
  const readers = await db.$transaction(async (tx) => {
    const { me, other } = await lockMembers(tx, myId, conversationId);
    if (await isWritten(tx, myId, conversationId, message.id)) return []; // the site sends it again: its first answer was lost
    if (!other) throw new AppError(403, 'PERSON_GONE');

    const user = await tx.user.findUniqueOrThrow({
      where: { id: other.userId },
      select: { isPrivate: true, following: { where: { targetId: myId }, select: { status: true } } },
    });
    if (writingOf({ ...other, user }) === 'WAIT') throw new AppError(403, 'WAIT_FOR_ACCEPT');

    // My own message makes the conversation usual for me. It must happen before the new message gets its number.
    await moveToMain(tx, me);
    // A person who follows me, or has asked to follow, gets my message without a request.
    if (other.state === 'REQUEST' && user.following.length > 0) await moveToMain(tx, other);

    const { id, text } = message;
    const { number } = await tx.message.create({ data: { id, conversationId, senderId: myId, kind: 'TEXT', text } });
    if (!other.wasWritten) {
      await tx.conversationMember.update({
        where: { conversationId_userId: { conversationId, userId: other.userId } },
        data: { wasWritten: true },
      });
    }
    return whoHears(number, myId, other);
  });
  tellChanged(conversationId, readers);

  const [view] = await toMessageViews(db, myId, [message.id]);
  if (!view) throw new AppError(404, 'NOT_FOUND'); // I have deleted it in another window
  return view;
}

/** Is this message of mine already here? An id that belongs to another message is refused. */
async function isWritten(tx: Prisma.TransactionClient, myId: string, conversationId: string, id: string): Promise<boolean> {
  const old = await tx.message.findUnique({ where: { id }, select: { senderId: true, conversationId: true } });
  if (!old) return false;
  if (old.senderId !== myId || old.conversationId !== conversationId) {
    throw new AppError(400, 'VALIDATION_ERROR', { id: 'INVALID' });
  }
  return true;
}

/** Deletes my message for both people. The database removes its file itself (onDelete: Cascade). */
export async function deleteMessage(db: PrismaClient, myId: string, id: string): Promise<void> {
  const message = await db.message.findUnique({ where: { id }, select: { senderId: true, conversationId: true, number: true } });
  if (!message) throw new AppError(404, 'NOT_FOUND');

  const readers = await db.$transaction(async (tx) => {
    const { me, other } = await lockMembers(tx, myId, message.conversationId); // a stranger gets 404
    const canSee = await tx.message.count({ where: { AND: [{ id }, visibleTo(me)] } });
    if (canSee === 0) throw new AppError(404, 'NOT_FOUND');
    if (message.senderId !== myId) throw new AppError(403, 'FORBIDDEN');
    await tx.message.deleteMany({ where: { id } });
    return whoHears(message.number, myId, other);
  });
  tellChanged(message.conversationId, readers);
}
