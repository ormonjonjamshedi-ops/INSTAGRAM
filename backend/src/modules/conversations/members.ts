// The two people of a conversation. Every person has his own row (ConversationMember) with his own state:
//   REQUEST   somebody I do not follow has written to me, and I have not answered yet
//   MAIN      a usual conversation
//   DECLINED  I have refused the request
// The other person never learns my state. He only learns whether he may write (see writingOf).
import { openTalks } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { Prisma, type ConversationMember } from '../../generated/prisma/client.js';

type Tx = Prisma.TransactionClient;

/** Hides every message, the future ones too: no message has a bigger number. */
export const HIDE_ALL = 2_147_483_647;

/**
 * Locks the conversation until the end of the transaction, so changes of one conversation go one after another.
 * A stranger gets 404, the same as for a missing conversation. So do the two people when one has blocked the other.
 */
export async function lockMembers(tx: Tx, myId: string, conversationId: string) {
  await tx.$queryRaw`SELECT "id" FROM "Conversation" WHERE "id" = ${conversationId} FOR UPDATE`;
  const members = await tx.conversationMember.findMany({ where: { conversationId, conversation: openTalks(myId) } });
  const me = members.find((member) => member.userId === myId);
  if (!me) throw new AppError(404, 'NOT_FOUND');
  return { me, other: members.find((member) => member.userId !== myId) }; // no other: his account is deleted
}

/** The messages that this person sees. */
export const visibleTo = ({ conversationId, hiddenUpTo }: ConversationMember): Prisma.MessageWhereInput =>
  ({ conversationId, number: { gt: hiddenUpTo } });

/** Who must hear about my message? I myself (my other windows) and the other person, if he has not declined the request. */
export const whoHears = (number: number, myId: string, other?: ConversationMember): string[] =>
  (other && number > other.hiddenUpTo ? [myId, other.userId] : [myId]);

/** Makes it a usual conversation for this person. What came while it was declined stays hidden forever. */
export async function moveToMain(tx: Tx, member: ConversationMember): Promise<void> {
  if (member.state === 'MAIN') return;
  const { conversationId, userId, state } = member;
  const hiddenUpTo = state === 'DECLINED' ? await lastNumber(tx, conversationId) : member.hiddenUpTo;
  await tx.conversationMember.update({
    where: { conversationId_userId: { conversationId, userId } },
    data: { state: 'MAIN', hiddenUpTo },
  });
}

async function lastNumber(tx: Tx, conversationId: string): Promise<number> {
  const { _max } = await tx.message.aggregate({ where: { conversationId }, _max: { number: true } });
  return _max.number ?? 0;
}

/**
 * May I write to this person?
 *   OPEN  yes
 *   WAIT  his account is private, he already has my message and has not accepted it
 *   GONE  his account is deleted
 * REQUEST and DECLINED must give the same answer: the sender must not notice that he was declined.
 */
export type Writing = 'OPEN' | 'WAIT' | 'GONE';

export function writingOf(other: { state: string; wasWritten: boolean; user: { isPrivate: boolean } } | undefined): Writing {
  if (!other) return 'GONE';
  return other.state !== 'MAIN' && other.wasWritten && other.user.isPrivate ? 'WAIT' : 'OPEN';
}
