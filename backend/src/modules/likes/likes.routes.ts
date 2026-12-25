// /api/posts/<id>/like: поставить like посту и забрать его. /api/posts/<id>/likes: кто его поставил.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import { AppError } from '../../core/errors.js';
import { readPage } from '../../core/page.js';
import { hasNoZero } from '../../core/user-rules.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { likePost, listLikers, unlikePost } from './likes.service.js';

export function likeRoutes(db: PrismaClient): Router {
  const router = Router();

  router.put('/:id/like', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    const postId = String(req.params.id);
    if (!hasNoZero(postId)) throw new AppError(404, 'NOT_FOUND');
    await likePost(db, me.id, postId);
    res.status(204).end();
  });

  router.delete('/:id/like', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    const postId = String(req.params.id);
    if (hasNoZero(postId)) await unlikePost(db, me.id, postId);
    res.status(204).end();
  });

  router.get('/:id/likes', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    const postId = String(req.params.id);
    if (!hasNoZero(postId)) throw new AppError(404, 'NOT_FOUND');
    res.set('Cache-Control', 'no-store').json(await listLikers(db, me.id, postId, readPage(req.query)));
  });

  return router;
}
