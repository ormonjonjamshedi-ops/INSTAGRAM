import { Router } from 'express';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { AppError } from '../../core/errors.js';

export function healthRoutes(db: PrismaClient): Router {
  return Router().get('/', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        db.$queryRaw`SELECT 1`,
        new Promise((_, reject) => (timer = setTimeout(reject, 3000))),
      ]);
    } catch {
      throw new AppError(503, 'DATABASE_UNAVAILABLE');
    } finally {
      clearTimeout(timer);
    }
    res.json({ status: 'ok', database: 'ok' });
  });
}
