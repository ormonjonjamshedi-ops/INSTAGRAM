// /api/users: the profiles of all people.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { getProfile } from './users.service.js';

export function usersRoutes(db: PrismaClient): Router {
  const router = Router();
  router.get('/:username', requireUser(db), async (req, res) => {
    const { id } = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json({ profile: await getProfile(db, id, String(req.params.username)) });
  });

  return router;
}
