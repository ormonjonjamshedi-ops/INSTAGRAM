// /api/posts/<id>/save: put a post into my saved list, take it out. /api/me/saved: the list.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import { AppError } from '../../core/errors.js';
import { readPage } from '../../core/page.js';
import { hasNoZero } from '../../core/user-rules.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { listSaved, savePost, unsavePost } from './saves.service.js';

export function saveRoutes(db: PrismaClient): Router {
  const router = Router();

  router.put('/:id/save', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    const postId = String(req.params.id);
    if (!hasNoZero(postId)) throw new AppError(404, 'NOT_FOUND');
    await savePost(db, me.id, postId);
    res.status(204).end();
  });

  router.delete('/:id/save', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    const postId = String(req.params.id);
    if (hasNoZero(postId)) await unsavePost(db, me.id, postId);
    res.status(204).end();
  });

  return router;
}

export function mySavedRoutes(db: PrismaClient): Router {
  const router = Router();
  router.get('/', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json(await listSaved(db, me.id, readPage(req.query)));
  });

  return router;
}
