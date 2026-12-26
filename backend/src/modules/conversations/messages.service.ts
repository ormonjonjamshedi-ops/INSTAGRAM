// Messages: writing, showing and deleting them.
import { canViewMessage, notBlocked, openTalks, visiblePosts, visibleStories } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import { mediaUrl } from '../../core/media-url.js';
import type { Currency, GroupEvent, MediaKind, MessageKind, Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { tellChanged } from '../live/live.hub.js';
import { lockUser } from '../posts/posts.service.js';
import { findStories, type LoneStory } from '../stories/stories.service.js';
import type { NewMessage } from './conversations.schema.js';
import { lockMembers, moveToMain, visibleTo, whoHears, writingOf } from './members.js';

const PAGE_SIZE = 20;

export type MessageView = {
  id: string;
  number: number; // a newer message has a bigger number
  isMine: boolean;
  sender: Person | null; // null: the account is deleted
  event: GroupEvent | null; // only for EVENT: the sender did it, `target` is the person he added or removed
  target: Person | null;
  durationSec: number | null; // how long a call was
  createdAt: string;
  kind: MessageKind;
  text: string | null;
  isForwarded: boolean; // we never say who wrote it first
  file: { id: string; kind: MediaKind; url: string; width: number; height: number; durationSec: number | null } | null;
  once: OnceState | null; // a file that every person can open only once; `file` is null then
  post: MessagePost | null; // null in a message with a post: the viewer may not see it, or it is deleted
  story: LoneStory | null; // the same; after 24 hours only its author sees it
  reactions: { user: Person; isMine: boolean; emoji: string }[]; // one person has one, the oldest is the first
};

/** `isOpened` is about the viewer himself, `viewCount` is only for the sender. */
export type OnceState = { kind: MediaKind; isOpened: boolean; viewCount: number };

export type Person = { id: string; username: string; fullName: string; avatarUrl: string | null };

// Never add the email, the phone or the birthday here.
export const personFields = { id: true, username: true, fullName: true, avatarId: true } as const;

export const toPerson = ({ id, username, fullName, avatarId }: Omit<Person, 'avatarUrl'> & { avatarId: string | null }): Person =>
  ({ id, username, fullName, avatarUrl: mediaUrl(avatarId) });

/** The short look of a post inside a message. */
type MessagePost = {
  id: string;
  author: Person;
  caption: string;
  cover: { kind: MediaKind; url: string } | null;
  isReel: boolean; // its only file is a video
  product?: { title: string; priceCents: number; currency: Currency }; // only when it is a thing for sale
};

/**
 * Turns the ids of messages into what the site shows, in the same order. A missing message is left out.
 * It does NOT check rights: give it only messages that the viewer may see.
 */
export async function toMessageViews(db: PrismaClient, viewerId: string, ids: string[]): Promise<MessageView[]> {
  const rows = await db.message.findMany({
    where: { id: { in: ids } },
    select: {
      id: true, number: true, senderId: true, createdAt: true, kind: true, text: true, isForwarded: true, postId: true, storyId: true,
      file: { select: { id: true, kind: true, width: true, height: true, durationSec: true } },
      event: true, durationSec: true, onceKind: true,
      onceViews: { select: { userId: true } },
      conversation: { select: { members: { where: { state: { not: 'MAIN' } }, select: { userId: true } } } },
      sender: { select: personFields },
      target: { select: personFields },
      reactions: {
        where: { user: notBlocked(viewerId) }, // in a group a blocked person can react too
        orderBy: { createdAt: 'asc' },
        select: { emoji: true, user: { select: personFields } },
      },
    },
  });
  const posts = await findPosts(db, viewerId, rows.flatMap((row) => row.postId ?? []));
  const stories = await findStories(db, viewerId, rows.flatMap((row) => row.storyId ?? []));
  const views = new Map(rows.map(({ senderId, createdAt, postId, storyId, file, reactions, sender, target, onceKind, onceViews, conversation, ...message }) => [message.id, {
    ...message,
    isMine: senderId === viewerId,
    sender: sender && toPerson(sender),
    target: target && toPerson(target),
    createdAt: createdAt.toISOString(),
    file: file && !onceKind ? { ...file, url: `/api/media/${file.id}` } : null,
    once: onceKind && {
      kind: onceKind,
      // The file can be gone although I have not opened it: there was a block between us at that time.
      isOpened: senderId !== viewerId && (!file || onceViews.some(({ userId }) => userId === viewerId)),
      // While it is a request, the sender does not learn that it was opened.
      viewCount: senderId === viewerId ? onceViews.filter(({ userId }) => !conversation.members.some((member) => member.userId === userId)).length : 0,
    },
    post: posts.get(postId ?? '') ?? null,
    story: stories.get(storyId ?? '') ?? null,
    reactions: reactions.map(({ emoji, user }) => ({ emoji, isMine: user.id === viewerId, user: toPerson(user) })),
  }]));
  return ids.flatMap((id) => views.get(id) ?? []);
}

/** Only the posts that this viewer may see right now. */
async function findPosts(db: PrismaClient, viewerId: string, ids: string[]): Promise<Map<string, MessagePost>> {
  if (ids.length === 0) return new Map();
  const rows = await db.post.findMany({
    where: { AND: [{ id: { in: ids } }, visiblePosts(viewerId)] },
    select: {
      id: true, caption: true, product: { select: { title: true, priceCents: true, currency: true } },
      // Never add the email, the phone or the birthday here.
      author: { select: { id: true, username: true, fullName: true, avatarId: true } },
      media: { orderBy: { position: 'asc' }, take: 2, select: { id: true, kind: true } }, // the second one only shows that this is not a reel
    },
  });
  return new Map(rows.map(({ id, caption, product, author: { avatarId, ...person }, media: [first, second] }) => [id, {
    id, caption,
    author: { ...person, avatarUrl: mediaUrl(avatarId) },
    cover: first ? { kind: first.kind, url: `/api/media/${first.id}` } : null,
    isReel: first?.kind === 'VIDEO' && !second,
    ...(product && { product }),
  }]));
}

/** The messages of a conversation, new first. */
export async function listMessages(db: PrismaClient, myId: string, conversationId: string, before?: number) {
  const me = await db.conversationMember.findFirst({ where: { conversationId, userId: myId, conversation: openTalks(myId) } });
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
    const { me, other, others, isGroup } = await lockMembers(tx, myId, conversationId);
    if (await isWritten(tx, myId, conversationId, message.id)) return []; // the site sends it again: its first answer was lost
    // The rules below are about a request from a stranger. A group has no requests.
    if (isGroup) return whoHears(await writeMessage(tx, myId, conversationId, message), myId, others);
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

    const number = await writeMessage(tx, myId, conversationId, message);
    if (!other.wasWritten) {
      await tx.conversationMember.update({
        where: { conversationId_userId: { conversationId, userId: other.userId } },
        data: { wasWritten: true },
      });
    }
    return whoHears(number, myId, others);
  });
  tellChanged(conversationId, readers);

  const [view] = await toMessageViews(db, myId, [message.id]);
  if (!view) throw new AppError(404, 'NOT_FOUND'); // I have deleted it in another window
  return view;
}

/** Saves the message and returns its number. */
async function writeMessage(tx: Prisma.TransactionClient, myId: string, conversationId: string, message: NewMessage): Promise<number> {
  if ('forwardId' in message) return copyMessage(tx, myId, conversationId, message);
  const { id } = message;
  if ('postId' in message) await checkPost(tx, myId, message.postId);
  if ('storyId' in message) await checkStory(tx, myId, message.storyId);
  // Before the message is written: later two messages with files could wait for each other forever.
  if ('mediaId' in message) await lockUser(tx, myId);
  const content = 'storyId' in message ? { kind: 'STORY' as const, storyId: message.storyId, text: message.text }
    : 'text' in message ? { kind: 'TEXT' as const, text: message.text }
    : 'postId' in message ? { kind: 'POST' as const, postId: message.postId }
      : { kind: 'FILE' as const };
  const onceKind = 'mediaId' in message && message.isOnce ? await kindForOnce(tx, message.mediaId) : null;
  const { number } = await tx.message.create({ data: { id, conversationId, senderId: myId, onceKind, ...content } });
  if ('mediaId' in message) await takeFile(tx, myId, id, message.mediaId);
  return number;
}

/** Writes a copy of a message that I see. The copy has its own file, so it stays when the first message is deleted. */
async function copyMessage(tx: Prisma.TransactionClient, myId: string, conversationId: string, { id, forwardId }: { id: string; forwardId: string }): Promise<number> {
  // A hidden, a deleted and a missing message give the same answer.
  const refused = new AppError(400, 'VALIDATION_ERROR', { forwardId: 'INVALID' });
  await tx.$queryRaw`SELECT "id" FROM "Message" WHERE "id" = ${forwardId} FOR KEY SHARE`; // nobody deletes it until we finish
  const first = await tx.message.findUnique({
    where: { id: forwardId },
    select: { kind: true, text: true, postId: true, storyId: true, onceKind: true, file: true },
  });
  if (!first || first.kind === 'EVENT' || first.onceKind || !await canViewMessage(tx, myId, forwardId)) throw refused;

  const { kind, text, postId, storyId, file } = first;
  if (kind === 'POST' && !(postId && await canSendPost(tx, myId, postId))) throw refused;
  if (kind === 'STORY' && !(storyId && await canSendStory(tx, myId, storyId))) throw refused;
  if (kind === 'FILE' && !file) throw refused;

  if (file) await lockUser(tx, myId); // see writeMessage
  const { number } = await tx.message.create({ data: { id, conversationId, senderId: myId, kind, text, postId, storyId, isForwarded: true } });
  if (file) {
    const { mimeType, sizeBytes, width, height, durationSec } = file;
    const copy = await tx.media.create({ data: { ownerId: myId, messageId: id, kind: file.kind, mimeType, sizeBytes, width, height, durationSec } });
    // The database copies the bytes itself, they do not travel to the server and back.
    await tx.$executeRaw`INSERT INTO "MediaBlob" ("mediaId", "data") SELECT ${copy.id}, "data" FROM "MediaBlob" WHERE "mediaId" = ${file.id}`;
  }
  return number;
}

/** I can send only a post that I see. A hidden post and a missing one give the same answer. */
async function checkPost(tx: Prisma.TransactionClient, myId: string, postId: string): Promise<void> {
  if (!await canSendPost(tx, myId, postId)) throw new AppError(400, 'VALIDATION_ERROR', { postId: 'INVALID' });
}

async function canSendPost(tx: Prisma.TransactionClient, myId: string, postId: string): Promise<boolean> {
  await tx.$queryRaw`SELECT "id" FROM "Post" WHERE "id" = ${postId} FOR KEY SHARE`; // nobody deletes it until we finish
  return (await tx.post.count({ where: { AND: [{ id: postId }, visiblePosts(myId)] } })) > 0;
}

/** The same for a story: a hidden, an old and a missing one give the same answer. */
async function checkStory(tx: Prisma.TransactionClient, myId: string, storyId: string): Promise<void> {
  if (!await canSendStory(tx, myId, storyId)) throw new AppError(400, 'VALIDATION_ERROR', { storyId: 'INVALID' });
}

async function canSendStory(tx: Prisma.TransactionClient, myId: string, storyId: string): Promise<boolean> {
  await tx.$queryRaw`SELECT "id" FROM "Story" WHERE "id" = ${storyId} FOR KEY SHARE`;
  return (await tx.story.count({ where: { AND: [{ id: storyId }, visibleStories(myId)] } })) > 0;
}

/** Only a photo or a video can be opened once. Whether the file is mine is checked in `takeFile`. */
async function kindForOnce(tx: Prisma.TransactionClient, mediaId: string): Promise<MediaKind> {
  const file = await tx.media.findUnique({ where: { id: mediaId }, select: { kind: true } });
  if (!file || file.kind === 'AUDIO') throw new AppError(400, 'VALIDATION_ERROR', { mediaId: 'INVALID' });
  return file.kind;
}

/** Puts my free file into the message. Call `lockUser` before it. We do not say why a file is bad: nobody may learn about the files of others. */
async function takeFile(tx: Prisma.TransactionClient, myId: string, messageId: string, mediaId: string): Promise<void> {
  const { count } = await tx.media.updateMany({
    where: { id: mediaId, ownerId: myId, postId: null, messageId: null, commentId: null, avatarOf: null, groupPhotoOf: null, story: null },
    data: { messageId },
  });
  if (count === 0) throw new AppError(400, 'VALIDATION_ERROR', { mediaId: 'INVALID' });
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

/** Deletes my message for everybody. The database removes its file itself (onDelete: Cascade). */
export async function deleteMessage(db: PrismaClient, myId: string, id: string): Promise<void> {
  const message = await db.message.findUnique({ where: { id }, select: { senderId: true, conversationId: true, number: true, kind: true } });
  if (!message) throw new AppError(404, 'NOT_FOUND');

  const readers = await db.$transaction(async (tx) => {
    const { me, others } = await lockMembers(tx, myId, message.conversationId); // a stranger gets 404
    const canSee = await tx.message.count({ where: { AND: [{ id }, visibleTo(me)] } });
    if (canSee === 0) throw new AppError(404, 'NOT_FOUND');
    if (message.senderId !== myId || message.kind === 'EVENT') throw new AppError(403, 'FORBIDDEN');
    await tx.message.deleteMany({ where: { id } });
    return whoHears(message.number, myId, others);
  });
  tellChanged(message.conversationId, readers);
}
