// /api/media: send a file, get a file.
import express, { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { requireUser, type Me } from '../../core/auth.js';
import { check } from '../../core/check.js';
import { AppError } from '../../core/errors.js';
import { hasNoZero } from '../../core/user-rules.js';
import { mediaUrl } from '../../core/media-url.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { findFile, findType, readBytes, saveFile, type FileSize } from './media.service.js';
import { readRange } from './range.js';
import { MAX_VOICE_BYTES, readVoice } from './voice.js';

const MB = 1024 * 1024;
const MAX_SECONDS = 30;
const side = (max: number) => z.coerce.number().int().min(1).max(max);
// Phones write 30.04 for a video of 30 seconds, so we compare whole seconds.
const seconds = z.coerce.number().positive().refine((length) => Math.round(length) <= MAX_SECONDS);

const limits = {
  IMAGE: { bytes: 3 * MB, rules: z.strictObject({ width: side(1440), height: side(1440) }) },
  VIDEO: { bytes: 15 * MB, rules: z.strictObject({ width: side(1280), height: side(1280), durationSec: seconds }) },
};

export function mediaRoutes(db: PrismaClient): Router {
  const router = Router();
  router.use(requireUser(db));

  router.post('/voice', receiveFile(MAX_VOICE_BYTES), async (req, res) => {
    const { id: ownerId } = res.locals.user as Me;
    const data = bytesOf(req.body);
    const { mimeType, durationSec } = await readVoice(data);
    const id = await saveFile(db, ownerId, data, { kind: 'AUDIO', mimeType }, { width: 0, height: 0, durationSec });
    res.status(201).json({ media: { id, url: mediaUrl(id) } });
  });

  router.post('/', receiveFile(limits.VIDEO.bytes), async (req, res) => {
    const { id: ownerId } = res.locals.user as Me;
    const data = bytesOf(req.body);
    const type = findType(data);
    if (!type) throw new AppError(415, 'FILE_TYPE');
    const { bytes, rules } = limits[type.kind];
    if (data.length > bytes) throw new AppError(413, 'FILE_TOO_LARGE');

    const id = await saveFile(db, ownerId, data, type, check<FileSize>(rules, req.query));
    res.status(201).json({ media: { id, url: mediaUrl(id) } });
  });

  router.get('/:id', async (req, res) => {
    const { id: viewerId } = res.locals.user as Me;
    if (!hasNoZero(req.params.id)) throw new AppError(404, 'NOT_FOUND');
    const { id, mimeType, sizeBytes } = await findFile(db, viewerId, req.params.id);

    const range = readRange(req.headers.range, sizeBytes);
    if (range === 'WRONG') {
      res.set('Content-Range', `bytes */${sizeBytes}`);
      throw new AppError(416, 'WRONG_RANGE');
    }
    if (range) res.status(206).set('Content-Range', `bytes ${range.start}-${range.end}/${sizeBytes}`);

    // no-cache: the browser keeps the file, but asks every time whether it may still show it.
    res.set({ 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes', ETag: `"${id}"` });
    res.type(mimeType).send(await readBytes(db, id, range));
  });

  return router;
}

/** An empty request has no bytes at all. */
const bytesOf = (body: unknown) => (Buffer.isBuffer(body) ? new Uint8Array(body) : new Uint8Array());

/** Puts the bytes of the file into req.body. */
const receiveFile = (maxBytes: number): RequestHandler => (req, res, next) => {
  const read = express.raw({ type: () => true, limit: maxBytes });
  read(req, res, (error?: unknown) => {
    const isTooLarge = (error as { status?: number } | undefined)?.status === 413;
    next(isTooLarge ? new AppError(413, 'FILE_TOO_LARGE') : error);
  });
};
