// GET /api/health answers one question: do the server and the database work?
import { Router } from 'express';
import { AppError } from '../../core/errors.js';
import type { PrismaClient } from '../../generated/prisma/client.js';

const MAX_WAIT = 3000; // 3 seconds

export function healthRoutes(db: PrismaClient): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.set('Cache-Control', 'no-store'); // the browser must always ask again

    try {
      // Whichever finishes first wins: the answer of the database or the time limit.
      await Promise.race([db.$queryRaw`SELECT 1`, failAfter(MAX_WAIT)]);
    } catch {
      throw new AppError(503, 'DATABASE_UNAVAILABLE');
    }

    res.json({ status: 'ok', database: 'ok' });
  });

  return router;
}

function failAfter(milliseconds: number): Promise<never> {
  return new Promise((_resolve, reject) => {
    setTimeout(() => reject(new Error('Too slow')), milliseconds);
  });
}
