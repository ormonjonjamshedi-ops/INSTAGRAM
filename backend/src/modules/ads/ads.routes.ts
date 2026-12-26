// /api/ads: the ads for the feed and for Reels. /api/ads/<id of a post>: the owner starts and stops one.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import { check } from '../../core/check.js';
import { AppError } from '../../core/errors.js';
import { readPage } from '../../core/page.js';
import { hasNoZero } from '../../core/user-rules.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { adRules, readAdPlace } from './ads.schema.js';
import { listAds, startAd, stopAd } from './ads.service.js';

export function adRoutes(db: PrismaClient): Router {
  const router = Router();
  router.use(requireUser(db));

  router.get('/', async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json(await listAds(db, myId, readAdPlace(req.query), readPage(req.query)));
  });

  router.put('/:postId', async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.json({ post: await startAd(db, myId, readId(req.params.postId), check(adRules, req.body).days) });
  });

  router.delete('/:postId', async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.json({ post: await stopAd(db, myId, readId(req.params.postId)) });
  });

  return router;
}

/** The database cannot search for the character \0, so there is no such post. */
function readId(id: string): string {
  if (!hasNoZero(id)) throw new AppError(404, 'NOT_FOUND');
  return id;
}
