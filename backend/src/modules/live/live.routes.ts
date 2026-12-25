// /api/live/ticket: the ticket for the live connection (see live.server.ts).
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { createTicket } from './live.hub.js';

export function liveRoutes(db: PrismaClient): Router {
  const router = Router();

  router.post('/ticket', requireUser(db), (_req, res) => {
    const { id: userId } = res.locals.user as Me;
    const ticket = createTicket({ userId, tokenHash: res.locals.tokenHash as string });
    res.set('Cache-Control', 'no-store').json({ ticket });
  });

  return router;
}
