// /api/reels: the screen of short videos. /api/users/<username>/reels and /api/me/liked-reels: the tabs of a profile.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import { AppError } from '../../core/errors.js';
import { readPage } from '../../core/page.js';
import { hasNoZero } from '../../core/user-rules.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { readTab } from './reels.schema.js';
import { getReel, listFriendsReels, listLikedReels, listReels, listUserReels } from './reels.service.js';

export function reelRoutes(db: PrismaClient): Router {
  const router = Router();

  router.get('/', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    const list = readTab(req.query) === 'friends' ? listFriendsReels : listReels;
    res.set('Cache-Control', 'no-store').json(await list(db, myId, readPage(req.query)));
  });

  router.get('/:id', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    const id = String(req.params.id);
    if (!hasNoZero(id)) throw new AppError(404, 'NOT_FOUND');
    res.set('Cache-Control', 'no-store').json({ reel: await getReel(db, myId, id) });
  });

  return router;
}

export function userReelRoutes(db: PrismaClient): Router {
  const router = Router();
  router.get('/:username/reels', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    const list = await listUserReels(db, myId, String(req.params.username), readPage(req.query));
    res.set('Cache-Control', 'no-store').json(list);
  });

  return router;
}

export function likedReelRoutes(db: PrismaClient): Router {
  const router = Router();
  router.get('/', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json(await listLikedReels(db, myId, readPage(req.query)));
  });

  return router;
}
