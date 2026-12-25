// /api/posts/<id>/repost: сделать репост и отменить его. /api/users/<username>/reposts: репосты человека.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import { AppError } from '../../core/errors.js';
import { readPage } from '../../core/page.js';
import { hasNoZero } from '../../core/user-rules.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { cancelRepost, listReposts, repostPost } from './reposts.service.js';

export function repostRoutes(db: PrismaClient): Router {
  const router = Router();

  router.put('/:id/repost', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    const postId = String(req.params.id);
    if (!hasNoZero(postId)) throw new AppError(404, 'NOT_FOUND');
    await repostPost(db, me.id, postId);
    res.status(204).end();
  });

  router.delete('/:id/repost', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    const postId = String(req.params.id);
    if (hasNoZero(postId)) await cancelRepost(db, me.id, postId);
    res.status(204).end();
  });

  return router;
}

export function userRepostRoutes(db: PrismaClient): Router {
  const router = Router();
  router.get('/:username/reposts', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    const list = await listReposts(db, me.id, String(req.params.username), readPage(req.query));
    res.set('Cache-Control', 'no-store').json(list);
  });

  return router;
}
