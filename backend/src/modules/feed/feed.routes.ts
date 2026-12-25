// /api/feed: главная страница, по десять постов.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { readFeedPage } from './feed.schema.js';
import { listFeed } from './feed.service.js';

export function feedRoutes(db: PrismaClient): Router {
  const router = Router();

  router.get('/', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json(await listFeed(db, myId, readFeedPage(req.query)));
  });

  return router;
}
