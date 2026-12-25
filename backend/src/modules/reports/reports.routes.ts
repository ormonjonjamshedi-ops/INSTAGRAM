// /api/reports: a person tells the admin about something bad.
import { Router } from 'express';
import { z } from 'zod';
import { requireUser, type Me } from '../../core/auth.js';
import { check } from '../../core/check.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { addReport, type NewReport } from './reports.service.js';

const reportRules = z.strictObject({
  kind: z.enum(['POST', 'COMMENT', 'USER']),
  id: z.uuid(),
  reason: z.enum(['SPAM', 'ABUSE', 'INAPPROPRIATE', 'OTHER']),
});

export function reportRoutes(db: PrismaClient): Router {
  const router = Router();

  router.post('/', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    await addReport(db, me.id, check<NewReport>(reportRules, req.body));
    res.status(204).end();
  });

  return router;
}
