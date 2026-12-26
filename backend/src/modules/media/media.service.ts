// The files of the site live in the database: photos, videos and voice messages.
import { canViewComment, canViewMessage, canViewPost, canViewStory } from '../../core/access.js';
import { AppError } from '../../core/errors.js';
import type { MediaKind, PrismaClient } from '../../generated/prisma/client.js';
import type { Range } from './range.js';

export type FileType = { kind: MediaKind; mimeType: string };
export type FileSize = { width: number; height: number; durationSec?: number };

export async function saveFile(
  db: PrismaClient, ownerId: string, data: Uint8Array<ArrayBuffer>, type: FileType, size: FileSize,
): Promise<string> {
  const { id } = await db.media.create({
    data: { ownerId, ...type, ...size, sizeBytes: data.length, blob: { create: { data } } },
    select: { id: true },
  });
  return id;
}

/**
 * Finds a file that the viewer may see, without its bytes.
 * An avatar is for everyone whom its owner has not blocked, the file of a post, a comment, a message, a story or a group is for those who see it,
 * any other file is only for its owner. The owner of a file in a message follows the rule of the message too.
 */
export async function findFile(db: PrismaClient, viewerId: string, id: string) {
  const file = await db.media.findUnique({
    where: { id },
    select: {
      id: true, ownerId: true, postId: true, messageId: true, commentId: true, mimeType: true, sizeBytes: true,
      avatarOf: { select: { id: true, blocked: { where: { blockedId: viewerId }, select: { blockedId: true } } } }, // has he blocked me?
      message: { select: { onceKind: true } },
      story: { select: { id: true } },
      groupPhotoOf: { select: { members: { where: { userId: viewerId }, select: { userId: true } } } }, // am I in the group?
    },
  });
  const maySee = file && (
    (file.ownerId === viewerId && !file.messageId) || file.avatarOf?.blocked.length === 0
    || (file.postId && await canViewPost(db, viewerId, file.postId))
    || (file.messageId && await canViewMessage(db, viewerId, file.messageId))
    || (file.commentId && await canViewComment(db, viewerId, file.commentId))
    || file.groupPhotoOf?.members.length === 1
    || (file.story && await canViewStory(db, viewerId, file.story.id))
    || (file.postId && await isReported(db, viewerId, { postId: file.postId }))
    || (file.commentId && await isReported(db, viewerId, { commentId: file.commentId }))
    || (file.avatarOf && await isReported(db, viewerId, { accusedId: file.avatarOf.id }))
  );
  // A file to see once has its own way to open (see once.service.ts), this address is closed for everybody.
  if (!maySee || file.message?.onceKind) throw new AppError(404, 'NOT_FOUND');
  return file;
}

/** The admin sees the files of what was reported, and nothing else of a hidden account (R-073). */
async function isReported(db: PrismaClient, viewerId: string, what: { postId: string } | { commentId: string } | { accusedId: string }): Promise<boolean> {
  const admin = await db.user.findFirst({ where: { id: viewerId, role: 'ADMIN' }, select: { id: true } });
  return admin !== null && (await db.report.count({ where: what })) > 0;
}

/** Reads the whole file, or only a part of it. The database cuts the part, so moving inside a video does not load all of it. */
export async function readBytes(db: PrismaClient, id: string, range: Range | null): Promise<Buffer> {
  if (!range) {
    const blob = await db.mediaBlob.findUnique({ where: { mediaId: id } });
    if (!blob) throw new AppError(404, 'NOT_FOUND');
    return Buffer.from(blob.data);
  }
  const from = range.start + 1; // the database counts from 1
  const length = range.end - range.start + 1;
  const [row] = await db.$queryRaw<{ part: Uint8Array }[]>`
    SELECT substring("data" from ${from}::int for ${length}::int) AS "part" FROM "MediaBlob" WHERE "mediaId" = ${id}`;
  if (!row) throw new AppError(404, 'NOT_FOUND');
  return Buffer.from(row.part);
}

/** Every kind of file starts with its own bytes. The name of the file can lie, the bytes cannot. */
export function findType(data: Uint8Array): { kind: 'IMAGE' | 'VIDEO'; mimeType: string } | null {
  const start = Buffer.from(data.subarray(0, 12)).toString('latin1');
  if (start.startsWith('\xff\xd8\xff')) return { kind: 'IMAGE', mimeType: 'image/jpeg' };
  if (start.startsWith('\x89PNG\r\n\x1a\n')) return { kind: 'IMAGE', mimeType: 'image/png' };
  if (start.startsWith('RIFF') && start.endsWith('WEBP')) return { kind: 'IMAGE', mimeType: 'image/webp' };
  // MP4: "ftyp" and the name of its family. MOV and HEIC also have "ftyp", but other families.
  if (/^ftyp(isom|iso\d|mp4\d|avc1|M4V )$/.test(start.slice(4))) return { kind: 'VIDEO', mimeType: 'video/mp4' };
  return null;
}
