// Conversations: opening, lists, requests and reading.
import { blockedWith, notBlocked, openTalks } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { mediaUrl } from '../../core/media-url.js';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';
import { tellChanged, tellTyping } from '../live/live.hub.js';
import type { Box } from './conversations.schema.js';
import { HIDE_ALL, lastNumber, lockMembers, moveToMain, visibleTo, writingOf, type Writing } from './members.js';
import { personFields, toMessageViews, toPerson, type MessageView, type Person } from './messages.service.js';

const PAGE_SIZE = 10;

export type ConversationView = {
  id: string;
  person: Person | null; // null: the account is deleted, or it is a group
  group: { name: string; photoUrl: string | null; memberCount: number; isAdmin: boolean } | null; // null: a talk of two people
  isRequest: boolean;
  writing: Writing;
  canCall: boolean; // both have accepted the talk; in a group always
  isUnread: boolean;
  isMuted: boolean; // it is not counted in the menu
  last: MessageView | null;
  seenId: string | null; // my last message that the other person has read; a group does not show it
};

/** Gives the conversation with this person, and makes it when there is none. */
export async function openConversation(db: PrismaClient, myId: string, userId: string): Promise<ConversationView> {
  if (userId === myId) throw new AppError(400, 'CANNOT_WRITE_SELF');
  const person = await db.user.findFirst({ where: { AND: [{ id: userId }, notBlocked(myId)] }, select: { id: true } });
  if (!person) throw new AppError(404, 'NOT_FOUND');

  const pairKey = [myId, userId].sort().join(':'); // the same for both people
  const old = await db.conversation.findUnique({ where: { pairKey }, select: { id: true } });
  if (old) return getConversation(db, myId, old.id);
  try {
    const members = { create: [{ userId: myId }, { userId }] };
    const { id } = await db.conversation.create({ data: { pairKey, members }, select: { id: true } });
    return await getConversation(db, myId, id);
  } catch (error) {
    const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : null;
    if (code === 'P2002') return openConversation(db, myId, userId); // the other person has opened it a moment ago
    if (code === 'P2003') throw new AppError(404, 'NOT_FOUND'); // the account was deleted a moment ago
    throw error;
  }
}

export async function getConversation(db: PrismaClient, myId: string, id: string): Promise<ConversationView> {
  const rows = await db.$queryRaw<Row[]>`${selectRows(myId)} WHERE ${isMine(myId)} AND me."conversationId" = ${id}`;
  const [view] = await toViews(db, myId, rows);
  if (!view) throw new AppError(404, 'NOT_FOUND');
  return view;
}

/** My usual conversations or my requests. The one with the newest message is the first. */
export async function listConversations(db: PrismaClient, myId: string, { box, before = HIDE_ALL }: { box: Box; before?: number }) {
  const state = box === 'main' ? 'MAIN' : 'REQUEST';
  const rows = await db.$queryRaw<Row[]>`
    ${selectRows(myId)}
    WHERE ${isMine(myId)} AND me."state" = ${state}::"MemberState" AND last."number" < ${before}
    ORDER BY last."number" DESC
    LIMIT ${PAGE_SIZE + 1}`; // one more row shows that there is a next part
  const shown = rows.slice(0, PAGE_SIZE);
  return {
    items: await toViews(db, myId, shown),
    nextCursor: rows.length > PAGE_SIZE ? String(shown.at(-1)?.lastNumber) : null,
  };
}

/** The numbers for the menu and for the link "Requests". */
export async function countConversations(db: PrismaClient, myId: string): Promise<{ unread: number; requests: number }> {
  const [row] = await db.$queryRaw<{ unread: number; requests: number }[]>`
    SELECT count(*) FILTER (WHERE "state" = 'MAIN' AND "isUnread" AND NOT "isMuted")::int AS "unread",
           count(*) FILTER (WHERE "state" = 'REQUEST' AND "lastId" IS NOT NULL)::int AS "requests"
    FROM (${selectRows(myId)} WHERE ${isMine(myId)}) AS mine`;
  return row ?? { unread: 0, requests: 0 };
}

export async function acceptConversation(db: PrismaClient, myId: string, id: string): Promise<void> {
  const people = await db.$transaction(async (tx) => {
    const { me, other } = await lockMembers(tx, myId, id);
    if (me.state === 'DECLINED') throw new AppError(404, 'NOT_FOUND');
    await moveToMain(tx, me);
    return [myId, ...(other ? [other.userId] : [])]; // the sender may write again
  });
  tellChanged(id, people);
}

/** Hides the request with all its messages, the future ones too. The sender is not told. */
export async function declineConversation(db: PrismaClient, myId: string, id: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const { me } = await lockMembers(tx, myId, id);
    if (me.state === 'MAIN') throw new AppError(404, 'NOT_FOUND'); // there is no request any more
    await tx.conversationMember.update({
      where: { conversationId_userId: { conversationId: id, userId: myId } },
      data: { state: 'DECLINED', hiddenUpTo: HIDE_ALL },
    });
  });
  tellChanged(id, [myId]); // only my other windows
}

/** Muted: messages come as before, but the site does not call me. */
export async function muteConversation(db: PrismaClient, myId: string, id: string, isMuted: boolean): Promise<void> {
  await db.$transaction(async (tx) => {
    await lockMembers(tx, myId, id); // a stranger gets 404
    await tx.conversationMember.update({ where: { conversationId_userId: { conversationId: id, userId: myId } }, data: { isMuted } });
  });
  tellChanged(id, [myId]); // only my other windows
}

/** Deletes the conversation from my list. A new message brings it back, but the old messages stay hidden from me. */
export async function clearConversation(db: PrismaClient, myId: string, id: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const { me, isGroup } = await lockMembers(tx, myId, id);
    if (isGroup || me.state !== 'MAIN') throw new AppError(403, 'FORBIDDEN'); // people leave a group and decline a request
    await tx.conversationMember.update({
      where: { conversationId_userId: { conversationId: id, userId: myId } },
      data: { clearedUpTo: await lastNumber(tx, id) },
    });
  });
  tellChanged(id, [myId]);
}

/** I have read the messages up to this number. */
export async function readConversation(db: PrismaClient, myId: string, id: string, number: number): Promise<void> {
  const people = await db.$transaction(async (tx) => {
    const { me, other } = await lockMembers(tx, myId, id);
    // Only a real message of the other person that I can see. A deleted account has no id, so NULL counts too.
    const newest = await tx.message.findFirst({
      where: { AND: [visibleTo(me), { number: { lte: number } }, { OR: [{ senderId: null }, { senderId: { not: myId } }] }] },
      orderBy: { number: 'desc' },
      select: { number: true },
    });
    if (!newest || newest.number <= me.readUpTo) return [];
    await tx.conversationMember.update({
      where: { conversationId_userId: { conversationId: id, userId: myId } },
      data: { readUpTo: newest.number },
    });
    // While it is a request, the sender does not learn that I have read it.
    return me.state === 'MAIN' && other ? [myId, other.userId] : [myId];
  });
  tellChanged(id, people);
}

/** Tells the others that I am writing right now. Nothing is saved. */
export async function startTyping(db: PrismaClient, myId: string, conversationId: string): Promise<void> {
  const members = await db.conversationMember.findMany({
    // In a group the people with a block stay out; the talk of two people is hidden by it as a whole.
    where: { conversationId, conversation: openTalks(myId), OR: [{ userId: myId }, { user: notBlocked(myId) }] },
    select: { userId: true, state: true },
  });
  if (!members.some((member) => member.userId === myId)) throw new AppError(404, 'NOT_FOUND');
  // While it is a request, nobody learns that the other person is here. In a group everybody is MAIN.
  if (members.some((member) => member.state !== 'MAIN')) return;
  tellTyping(conversationId, myId, members.map((member) => member.userId).filter((id) => id !== myId));
}

/** I follow this person now, so his conversation is not a request any more. Call it after the follow is saved. */
export async function openForFollower(db: PrismaClient, myId: string, userId: string): Promise<void> {
  const pairKey = [myId, userId].sort().join(':');
  const conversation = await db.conversation.findUnique({ where: { pairKey }, select: { id: true } });
  if (!conversation) return;
  const isOpened = await db.$transaction(async (tx) => {
    const { me } = await lockMembers(tx, myId, conversation.id);
    await moveToMain(tx, me);
    return me.state !== 'MAIN';
  });
  if (isOpened) tellChanged(conversation.id, [myId, userId]);
}

type Row = { id: string; state: string; lastId: string | null; lastNumber: number | null; isUnread: boolean; isMuted: boolean; seenId: string | null };

/** My row of a conversation that no block hides; a block never hides a group. Use it with selectRows. */
const isMine = (myId: string) => Prisma.sql`me."userId" = ${myId} AND (talk."isGroup" OR NOT EXISTS (
  SELECT 1 FROM "ConversationMember" person
  WHERE person."conversationId" = me."conversationId" AND person."userId" <> ${myId} AND ${blockedWith(myId, Prisma.sql`person."userId"`)}))`;

/** A message of a person without a block, and not a line about a blocked one. The same rule as unblockedMessages. */
const isOpen = (myId: string) =>
  Prisma.sql`NOT ${blockedWith(myId, Prisma.sql`m."senderId"`)} AND NOT ${blockedWith(myId, Prisma.sql`m."targetId"`)}`;

/** One row for every conversation of mine: its last message, is it unread, and what the other person has read. */
const selectRows = (myId: string) => Prisma.sql`
  SELECT me."conversationId" AS "id", me."state"::text AS "state", me."isMuted" AS "isMuted", last."id" AS "lastId", last."number" AS "lastNumber",
    EXISTS (
      SELECT 1 FROM "Message" m
      WHERE m."conversationId" = me."conversationId" AND m."number" > GREATEST(me."hiddenUpTo", me."clearedUpTo", me."readUpTo")
        AND m."senderId" IS DISTINCT FROM ${myId} AND ${isOpen(myId)}
        AND m."event" IS DISTINCT FROM 'CALL' -- only a missed call is news
    ) AS "isUnread",
    (
      -- Only a person who has accepted the conversation shows what he has read. Messages hidden from him do not count.
      -- "clearedUpTo" is not here on purpose: I must not notice that he has deleted the conversation.
      SELECT m."id" FROM "Message" m
      JOIN "ConversationMember" other ON other."conversationId" = m."conversationId"
        AND other."userId" <> ${myId} AND other."state" = 'MAIN' AND other."readUpTo" >= m."number" AND other."hiddenUpTo" < m."number"
      WHERE m."conversationId" = me."conversationId" AND m."senderId" = ${myId} AND NOT talk."isGroup"
      ORDER BY m."number" DESC LIMIT 1
    ) AS "seenId"
  FROM "ConversationMember" me
  JOIN "Conversation" talk ON talk."id" = me."conversationId"
  LEFT JOIN LATERAL (
    SELECT m."id", m."number" FROM "Message" m
    WHERE m."conversationId" = me."conversationId" AND m."number" > GREATEST(me."hiddenUpTo", me."clearedUpTo") AND ${isOpen(myId)}
    ORDER BY m."number" DESC LIMIT 1
  ) last ON true`;

async function toViews(db: PrismaClient, myId: string, rows: Row[]): Promise<ConversationView[]> {
  const ids = rows.map((row) => row.id);
  const [others, groups, messages] = await Promise.all([
    db.conversationMember.findMany({
      where: { conversationId: { in: ids }, userId: { not: myId }, conversation: { isGroup: false } },
      select: {
        conversationId: true, state: true, wasWritten: true,
        user: { select: { ...personFields, isPrivate: true } },
      },
    }),
    db.conversation.findMany({
      where: { id: { in: ids }, isGroup: true },
      select: {
        id: true, name: true, photoId: true,
        members: { orderBy: { seat: 'asc' }, take: 1, select: { userId: true } }, // the admin
        _count: { select: { members: { where: { user: notBlocked(myId) } } } },
      },
    }),
    toMessageViews(db, myId, rows.flatMap((row) => row.lastId ?? [])),
  ]);

  return rows.map(({ id, state, lastId, isUnread, isMuted, seenId }) => {
    const other = others.find((member) => member.conversationId === id);
    const group = groups.find((one) => one.id === id);
    const last = messages.find((message) => message.id === lastId) ?? null;
    return {
      id,
      person: other ? toPerson(other.user) : null,
      group: group ? {
        name: group.name ?? '', photoUrl: mediaUrl(group.photoId), memberCount: group._count.members, isAdmin: group.members[0]?.userId === myId,
      } : null,
      isRequest: state === 'REQUEST' && last !== null,
      canCall: group !== undefined || (state === 'MAIN' && other?.state === 'MAIN'),
      writing: group ? 'OPEN' : writingOf(other),
      isUnread,
      isMuted,
      last,
      seenId,
    };
  });
}
