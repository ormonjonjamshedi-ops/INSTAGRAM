// /api/me/notifications: what other people did with my posts and comments, and who follows me.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import { check } from '../../core/check.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { readSpotPage, seenRules } from './notifications.schema.js';
import { countNew, listNotifications, markSeen } from './notifications.service.js';

export function notificationRoutes(db: PrismaClient): Router {
  const router = Router();

  router.get('/', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json(await listNotifications(db, myId, readSpotPage(req.query)));
  });

  router.get('/count', requireUser(db), async (_req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json({ total: await countNew(db, myId) });
  });

  router.put('/seen', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    await markSeen(db, myId, check(seenRules, req.body).until);
    res.status(204).end();
  });

  return router;
}
