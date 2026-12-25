// /api/me: my own account. See it, edit it, change the photo, delete everything.
import { Router } from 'express';
import { endSession, requireUser, type Me } from '../../core/auth.js';
import { check } from '../../core/check.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { closeLines } from '../live/live.hub.js';
import { avatarRules, deleteRules, editRules } from './users.rules.js';
import { deleteMe, editMe, setAvatar } from './users.service.js';

export function meRoutes(db: PrismaClient, appOrigin: string): Router {
  const router = Router();
  router.use(requireUser(db));

  router.get('/', (_req, res) => {
    res.set('Cache-Control', 'no-store').json({ user: res.locals.user as Me });
  });

  router.patch('/', async (req, res) => {
    const { id } = res.locals.user as Me;
    res.json({ user: await editMe(db, id, check(editRules, req.body)) });
  });

  router.delete('/', async (req, res) => {
    const { id } = res.locals.user as Me;
    await deleteMe(db, id, check(deleteRules, req.body).password);
    closeLines((owner) => owner.userId === id);
    await endSession(db, req, res, appOrigin);
    res.status(204).end();
  });

  router.put('/avatar', async (req, res) => {
    const { id } = res.locals.user as Me;
    res.json({ user: await setAvatar(db, id, check(avatarRules, req.body).mediaId) });
  });

  router.delete('/avatar', async (_req, res) => {
    const { id } = res.locals.user as Me;
    res.json({ user: await setAvatar(db, id, null) });
  });

  return router;
}
