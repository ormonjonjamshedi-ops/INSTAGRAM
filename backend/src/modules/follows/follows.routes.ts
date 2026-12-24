// Адреса подписок. Сами правила лежат в follows.service.ts.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { follow, unfollow } from './follows.service.js';

/** Всё, что начинается с /api/users. */
export function followRoutes(db: PrismaClient): Router {
  const router = Router();

  router.put('/:id/follow', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    const followState = await follow(db, me.id, String(req.params.id));
    res.json({ followState });
  });

  router.delete('/:id/follow', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    await unfollow(db, me.id, String(req.params.id));
    res.status(204).end();
  });

  return router;
}
