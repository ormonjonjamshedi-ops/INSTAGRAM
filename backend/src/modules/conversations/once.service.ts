// A photo or a video that every person can open only once. Its address is never given, only its bytes, and only here.
import { canViewMessage } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { tellChanged } from '../live/live.hub.js';
import { readBytes } from '../media/media.service.js';

const RETRY_TIME = 2 * 60_000; // the answer can be lost on its way, then the same page asks again

/** Opens the file for me. `openId` is made by the page: with another one the file cannot be opened the second time. */
export async function openOnce(db: PrismaClient, myId: string, id: string, openId: string): Promise<{ mimeType: string; data: Buffer }> {
  if (!await canViewMessage(db, myId, id)) throw new AppError(404, 'NOT_FOUND');
  const message = await db.message.findUnique({
    where: { id },
    select: {
      senderId: true, conversationId: true, onceKind: true, file: { select: { id: true, mimeType: true } },
      conversation: { select: { members: { where: { userId: myId }, select: { state: true } } } },
    },
  });
  if (!message?.onceKind) throw new AppError(404, 'NOT_FOUND');
  if (message.senderId === myId) throw new AppError(403, 'FORBIDDEN');
  if (!message.file) throw new AppError(410, 'ONCE_USED');
  const data = await readBytes(db, message.file.id, null); // before the mark: without the bytes nothing is counted

  // The database lets only one of two requests write the row.
  const { count } = await db.onceView.createMany({ data: { messageId: id, userId: myId, openId }, skipDuplicates: true });
  if (count === 0) {
    const old = await db.onceView.findUnique({ where: { messageId_userId: { messageId: id, userId: myId } } });
    if (old?.openId !== openId || old.openedAt.getTime() < Date.now() - RETRY_TIME) throw new AppError(410, 'ONCE_USED');
  } else {
    // While it is a request, the sender does not learn that I have opened it.
    const isUsual = message.conversation.members[0]?.state === 'MAIN';
    tellChanged(message.conversationId, isUsual && message.senderId ? [myId, message.senderId] : [myId]);
  }
  return { mimeType: message.file.mimeType, data };
}

/**
 * Removes the files that nobody can open any more, the messages stay. Returns how many files were removed.
 * We wait for a member who sees the message and has not opened it. Not for those who have left, have deleted
 * the conversation from their list, came later or have a block with the sender.
 */
export async function removeSeenFiles(db: PrismaClient, now = new Date()): Promise<number> {
  const limit = new Date(now.getTime() - RETRY_TIME);
  return db.$executeRaw`
    DELETE FROM "Media" file USING "Message" m
    WHERE file."messageId" = m."id" AND m."onceKind" IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM "OnceView" v WHERE v."messageId" = m."id" AND v."openedAt" > ${limit})
      AND NOT EXISTS (
        SELECT 1 FROM "ConversationMember" reader
        WHERE reader."conversationId" = m."conversationId" AND reader."userId" IS DISTINCT FROM m."senderId"
          AND m."number" > GREATEST(reader."hiddenUpTo", reader."clearedUpTo")
          AND NOT EXISTS (SELECT 1 FROM "OnceView" v WHERE v."messageId" = m."id" AND v."userId" = reader."userId")
          AND NOT EXISTS (
            SELECT 1 FROM "Block" b
            WHERE (b."blockerId" = reader."userId" AND b."blockedId" = m."senderId")
               OR (b."blockerId" = m."senderId" AND b."blockedId" = reader."userId")
          )
      )`;
}

/** Removes them now and then every minute. */
export function startOnceCleaner(db: PrismaClient): void {
  const clean = () => {
    removeSeenFiles(db).catch((error: Error) => console.error('Opened files were not removed:', error.name));
  };
  clean();
  setInterval(clean, 60_000).unref(); // unref: the cleaner alone does not keep the program running
}
