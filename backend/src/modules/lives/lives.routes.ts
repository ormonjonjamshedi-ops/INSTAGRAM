// Адреса прямого эфира: всё, что начинается с /api/lives. Правила лежат в lives.service.ts.
import { Router, type Response } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import { AppError } from '../../core/errors.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { commentRules } from './lives.schema.js';
import type { Caller, Lives } from './lives.service.js';

const callerOf = (res: Response): Caller => ({ id: (res.locals.user as Me).id, tokenHash: res.locals.tokenHash as string });

export function livesRoutes(db: PrismaClient, lives: Lives): Router {
  const router = Router();
  router.use(requireUser(db), (_req, res, next) => {
    res.set('Cache-Control', 'no-store'); // в ответах есть токены
    next();
  });

  router.get('/', async (_req, res) => {
    res.json({ enabled: lives.isOn, items: await lives.list(callerOf(res).id) });
  });

  router.post('/', async (_req, res) => {
    res.status(201).json(await lives.start(callerOf(res)));
  });

  router.get('/:id', async (req, res) => {
    res.json({ live: await lives.get(callerOf(res).id, req.params.id) });
  });

  router.delete('/:id', async (req, res) => {
    await lives.end(callerOf(res).id, req.params.id);
    res.status(204).end();
  });

  router.post('/:id/viewers', async (req, res) => {
    res.status(201).json(await lives.enter(callerOf(res), req.params.id));
  });

  router.post('/:id/comments', async (req, res) => {
    const body = commentRules.safeParse(req.body);
    if (!body.success) throw new AppError(400, 'VALIDATION_ERROR', { text: 'INVALID' });
    await lives.comment(callerOf(res), req.params.id, body.data.text);
    res.status(204).end();
  });

  router.post('/:id/hearts', async (req, res) => {
    await lives.heart(callerOf(res), req.params.id);
    res.status(204).end();
  });

  return router;
}
