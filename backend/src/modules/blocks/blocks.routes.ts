// /api/users/<id>/block and /api/me/blocked.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import { AppError } from '../../core/errors.js';
import { readPage } from '../../core/page.js';
import { hasNoZero } from '../../core/user-rules.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { blockPerson, listBlocked, unblockPerson } from './blocks.service.js';

export function blockRoutes(db: PrismaClient): Router {
  const router = Router();

  router.put('/:id/block', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    await blockPerson(db, me.id, readId(req.params.id));
    res.status(204).end();
  });

  router.delete('/:id/block', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    await unblockPerson(db, me.id, readId(req.params.id));
    res.status(204).end();
  });

  return router;
}

export function myBlockedRoutes(db: PrismaClient): Router {
  const router = Router();

  router.get('/', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json(await listBlocked(db, me.id, readPage(req.query)));
  });

  return router;
}

/** The database cannot search for the character \0, so there is no such person. */
function readId(part: unknown): string {
  const id = String(part);
  if (!hasNoZero(id)) throw new AppError(404, 'NOT_FOUND');
  return id;
}
