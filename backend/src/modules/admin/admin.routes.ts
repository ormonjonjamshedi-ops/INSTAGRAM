// /api/admin: reports and bans. For everybody but the admin these addresses do not exist.
import { Router } from 'express';
import { z } from 'zod';
import { requireAdmin, requireUser } from '../../core/auth.js';
import { check } from '../../core/check.js';
import { AppError } from '../../core/errors.js';
import { readPage } from '../../core/page.js';
import { hasNoZero } from '../../core/user-rules.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { banAccused, deleteReported, listBanned, listReports, rejectReports, unban, type Box } from './admin.service.js';

const boxRules = z.object({ box: z.enum(['new', 'closed']) });

export function adminRoutes(db: PrismaClient): Router {
  const router = Router();
  router.use(requireUser(db), requireAdmin);
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/reports', async (req, res) => {
    const { box } = check<{ box: Box }>(boxRules, req.query);
    res.json(await listReports(db, res.locals.user.id, box, readPage(req.query)));
  });

  const decisions = { delete: deleteReported, reject: rejectReports, ban: banAccused };
  for (const [name, decide] of Object.entries(decisions)) {
    router.post(`/reports/:id/${name}`, async (req, res) => {
      await decide(db, readId(req.params.id));
      res.status(204).end();
    });
  }

  router.get('/banned', async (req, res) => {
    res.json(await listBanned(db, readPage(req.query)));
  });

  router.delete('/banned/:userId', async (req, res) => {
    await unban(db, readId(req.params.userId));
    res.status(204).end();
  });

  return router;
}

/** The database cannot search for the character \0, so there is no such row. */
function readId(part: unknown): string {
  const id = String(part);
  if (!hasNoZero(id)) throw new AppError(404, 'NOT_FOUND');
  return id;
}
