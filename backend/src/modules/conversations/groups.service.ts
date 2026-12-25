// Groups: making one, its name and photo, who comes and who goes.
// The admin is the member with the smallest seat. When he goes, the next one is the admin by himself.
import { notBlocked } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { Prisma, type GroupEvent, type PrismaClient } from '../../generated/prisma/client.js';
import { tellChanged } from '../live/live.hub.js';
import type { GroupEdit, NewGroup } from './conversations.schema.js';
import { getConversation, type ConversationView } from './conversations.service.js';
import { lastNumber, lockMembers, whoHears } from './members.js';
import { personFields, toPerson, type Person } from './messages.service.js';

const MAX_MEMBERS = 32; // with the person who makes the group
const MIN_OTHERS = 2;

type Tx = Prisma.TransactionClient;

/** Makes a group. The site gives its id, so the same request sent twice makes one group. */
export async function createGroup(db: PrismaClient, myId: string, { id, name, userIds, mediaId }: NewGroup): Promise<ConversationView> {
  const people = [...new Set(userIds)].filter((userId) => userId !== myId);
  if (people.length < MIN_OTHERS) throw new AppError(400, 'VALIDATION_ERROR', { userIds: 'TOO_SHORT' });
  if (people.length >= MAX_MEMBERS) throw new AppError(409, 'GROUP_FULL');

  const isNew = await oneAtATime(() => db.$transaction(async (tx) => {
    const old = await tx.conversation.findUnique({ where: { id }, select: { isGroup: true, members: { where: { userId: myId } } } });
    if (old) {
      if (!old.isGroup || old.members.length === 0) throw new AppError(400, 'VALIDATION_ERROR', { id: 'INVALID' });
      return false; // the first answer was lost
    }
    await checkPeople(tx, myId, people);
    if (mediaId) await checkPhoto(tx, myId, mediaId);
    await tx.conversation.create({ data: { id, isGroup: true, name, photoId: mediaId } });
    await tx.conversationMember.create({ data: { conversationId: id, userId: myId, state: 'MAIN' } }); // the first seat
    await tx.conversationMember.createMany({ data: people.map((userId) => ({ conversationId: id, userId, state: 'MAIN' as const })) });
    await writeEvent(tx, id, myId, 'CREATED', { text: name });
    return true;
  }));
  if (isNew) tellChanged(id, [myId, ...people]);
  return getConversation(db, myId, id);
}

/** Every member may change the name and the photo. `mediaId: null` removes the photo. */
export async function editGroup(db: PrismaClient, myId: string, id: string, { name, mediaId }: GroupEdit): Promise<ConversationView> {
  const readers = await db.$transaction(async (tx) => {
    const { others } = await lockGroup(tx, myId, id);
    const old = await tx.conversation.findUniqueOrThrow({ where: { id }, select: { name: true, photoId: true } });
    let number = 0;
    if (name !== undefined && name !== old.name) {
      await tx.conversation.update({ where: { id }, data: { name } });
      number = await writeEvent(tx, id, myId, 'NAMED', { text: name });
    }
    if (mediaId !== undefined && mediaId !== old.photoId) {
      if (mediaId) await checkPhoto(tx, myId, mediaId);
      await tx.conversation.update({ where: { id }, data: { photoId: mediaId } });
      if (old.photoId) await tx.media.deleteMany({ where: { id: old.photoId } });
      number = await writeEvent(tx, id, myId, 'PHOTO');
    }
    return number > 0 ? whoHears(number, myId, others) : [];
  });
  tellChanged(id, readers);
  return getConversation(db, myId, id);
}

export type GroupMember = Person & { isAdmin: boolean };

/** Who came first is the first. A person with a block between us is not shown (Q-172). */
export async function listMembers(db: PrismaClient, myId: string, id: string): Promise<GroupMember[]> {
  const members = await db.conversationMember.findMany({
    where: { conversationId: id, conversation: { isGroup: true, members: { some: { userId: myId } } } },
    orderBy: { seat: 'asc' },
    select: { userId: true },
  });
  if (members.length === 0) throw new AppError(404, 'NOT_FOUND');
  const people = await db.user.findMany({
    where: { AND: [{ id: { in: members.map((member) => member.userId) } }, notBlocked(myId)] }, select: personFields,
  });
  return members.flatMap(({ userId }, place) => {
    const person = people.find((one) => one.id === userId);
    return person ? { ...toPerson(person), isAdmin: place === 0 } : [];
  });
}

/** Every member may add people. They come at once, without a request, and see only the messages after this moment. */
export async function addMembers(db: PrismaClient, myId: string, id: string, userIds: string[]): Promise<void> {
  const readers = await oneAtATime(() => db.$transaction(async (tx) => {
    const { me, others } = await lockGroup(tx, myId, id);
    const people = [...new Set(userIds)];
    await checkPeople(tx, myId, people);
    const members = [me, ...others];
    const fresh = people.filter((userId) => !members.some((member) => member.userId === userId));
    if (members.length + fresh.length > MAX_MEMBERS) throw new AppError(409, 'GROUP_FULL');

    const hiddenUpTo = await lastNumber(tx, id);
    for (const userId of fresh) {
      await tx.conversationMember.create({ data: { conversationId: id, userId, state: 'MAIN', hiddenUpTo } });
      await writeEvent(tx, id, myId, 'ADDED', { targetId: userId });
    }
    return fresh.length > 0 ? [...members.map((member) => member.userId), ...fresh] : [];
  }));
  tellChanged(id, readers);
}

/** I leave the group, or the admin removes another person. The messages stay. */
export async function removeMember(db: PrismaClient, myId: string, id: string, userId: string): Promise<void> {
  const readers = await db.$transaction(async (tx) => {
    const { others, isAdmin } = await lockGroup(tx, myId, id);
    const isLeaving = userId === myId;
    if (!isLeaving && !isAdmin) throw new AppError(403, 'FORBIDDEN');
    if (!isLeaving && !others.some((other) => other.userId === userId)) throw new AppError(404, 'NOT_FOUND');

    await tx.conversationMember.delete({ where: { conversationId_userId: { conversationId: id, userId } } });
    if (others.length === 0) await tx.conversation.delete({ where: { id } }); // nobody is left
    else if (isLeaving) await writeEvent(tx, id, myId, 'LEFT');
    else await writeEvent(tx, id, myId, 'REMOVED', { targetId: userId });
    return [myId, ...others.map((other) => other.userId)]; // the removed person too: the group goes away from his screen
  });
  tellChanged(id, readers);
}

/** The same as lockMembers, but a talk of two people looks missing here. */
async function lockGroup(tx: Tx, myId: string, id: string) {
  const members = await lockMembers(tx, myId, id);
  if (!members.isGroup) throw new AppError(404, 'NOT_FOUND');
  return members;
}

/** A missing person and a person with a block between us give the same answer. */
async function checkPeople(tx: Tx, myId: string, userIds: string[]): Promise<void> {
  const count = await tx.user.count({ where: { AND: [{ id: { in: userIds } }, notBlocked(myId)] } });
  if (count !== userIds.length) throw new AppError(404, 'NOT_FOUND');
}

/** The photo must be my own free file. We do not say why it is bad: nobody may learn about the files of others. */
async function checkPhoto(tx: Tx, myId: string, mediaId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "Media" WHERE "id" = ${mediaId} AND "ownerId" = ${myId} FOR UPDATE`; // the cleaner waits
  const count = await tx.media.count({
    where: {
      id: mediaId, ownerId: myId, kind: 'IMAGE',
      postId: null, messageId: null, commentId: null, avatarOf: null, groupPhotoOf: null, story: null,
    },
  });
  if (count === 0) throw new AppError(400, 'VALIDATION_ERROR', { mediaId: 'INVALID' });
}

/** Writes a line about the group and returns its number. */
async function writeEvent(tx: Tx, conversationId: string, senderId: string, event: GroupEvent, more: { text?: string; targetId?: string } = {}) {
  const { number } = await tx.message.create({ data: { conversationId, senderId, kind: 'EVENT', event, ...more } });
  return number;
}

/** Two equal requests at the same moment: the second one runs again and finds what the first one has made. */
async function oneAtATime<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : null;
    if (code === 'P2002') return run();
    if (code === 'P2003') throw new AppError(404, 'NOT_FOUND'); // an account was deleted a moment ago
    throw error;
  }
}
