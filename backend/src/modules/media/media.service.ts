// The files of the site live in the database. Now only photos; feature 004 adds videos.
import type { PrismaClient } from '../../generated/prisma/client.js';
import { AppError } from '../../core/errors.js';

type Size = { width: number; height: number };

export async function savePhoto(db: PrismaClient, ownerId: string, data: Uint8Array<ArrayBuffer>, size: Size): Promise<string> {
  const mimeType = photoType(data);
  if (!mimeType) throw new AppError(415, 'FILE_TYPE');
  const { id } = await db.media.create({
    data: { ownerId, kind: 'IMAGE', mimeType, sizeBytes: data.length, ...size, blob: { create: { data } } },
    select: { id: true },
  });
  return id;
}

/** An avatar is for every logged-in person. Any other file is only for its owner (005 adds the files of posts). */
export async function readFile(db: PrismaClient, viewerId: string, id: string) {
  const file = await db.media.findFirst({
    where: { id, OR: [{ ownerId: viewerId }, { avatarOf: { isNot: null } }] },
    select: { mimeType: true, blob: { select: { data: true } } },
  });
  if (!file?.blob) throw new AppError(404, 'NOT_FOUND');
  return { mimeType: file.mimeType, data: file.blob.data };
}

/** Every kind of file starts with its own bytes. The name of the file can lie, the bytes cannot. */
function photoType(data: Uint8Array): string | null {
  const start = Buffer.from(data.subarray(0, 12)).toString('latin1');
  if (start.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (start.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (start.startsWith('RIFF') && start.endsWith('WEBP')) return 'image/webp';
  return null;
}
