// /api/media: send a file, get a file.
import express, { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { requireUser, type Me } from '../../core/auth.js';
import { check } from '../../core/check.js';
import { AppError } from '../../core/errors.js';
import { hasNoZero } from '../../core/user-rules.js';
import { mediaUrl } from '../../core/media-url.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { readFile, savePhoto } from './media.service.js';

const MAX_PHOTO = 3 * 1024 * 1024; // 3 MB
const side = z.coerce.number().int().min(1).max(1440);
const sizeRules = z.strictObject({ width: side, height: side });

export function mediaRoutes(db: PrismaClient): Router {
  const router = Router();
  router.use(requireUser(db));

  router.post('/', readBytes, async (req, res) => {
    const { id: ownerId } = res.locals.user as Me;
    const size = check<{ width: number; height: number }>(sizeRules, req.query);
    if (!Buffer.isBuffer(req.body)) throw new AppError(415, 'FILE_TYPE');
    const id = await savePhoto(db, ownerId, new Uint8Array(req.body), size);
    res.status(201).json({ media: { id, url: mediaUrl(id) } });
  });

  router.get('/:id', async (req, res) => {
    const { id: viewerId } = res.locals.user as Me;
    const id = req.params.id;
    if (!hasNoZero(id)) throw new AppError(404, 'NOT_FOUND');
    const { mimeType, data } = await readFile(db, viewerId, id);
    // no-cache: the browser keeps the file, but asks every time whether it may still show it.
    res.set({ 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff', ETag: `"${id}"` });
    res.type(mimeType).send(Buffer.from(data));
  });

  return router;
}

/** Puts the bytes of the file into req.body. */
const readBytes: RequestHandler = (req, res, next) => {
  const read = express.raw({ type: () => true, limit: MAX_PHOTO });
  read(req, res, (error?: unknown) => {
    const isTooLarge = (error as { status?: number } | undefined)?.status === 413;
    next(isTooLarge ? new AppError(413, 'FILE_TOO_LARGE') : error);
  });
};
