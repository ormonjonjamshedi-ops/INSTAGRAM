// Адреса прямого эфира: всё, что начинается с /api/lives. Правила лежат в lives.service.ts.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { createLives } from './lives.service.js';
import { createStore, siteMark } from './lives.store.js';
import type { VideoRooms } from './video-rooms.js';

export function livesRoutes(db: PrismaClient, appOrigin: string, rooms?: VideoRooms): Router {
  const router = Router();
  const lives = createLives(db, createStore(siteMark(appOrigin)), rooms);
  router.use(requireUser(db), (_req, res, next) => {
    res.set('Cache-Control', 'no-store'); // в ответах есть токены
    next();
  });

  router.post('/', async (_req, res) => {
    const me = res.locals.user as Me;
    res.status(201).json(await lives.start(me.id));
  });

  router.get('/:id', async (req, res) => {
    const me = res.locals.user as Me;
    res.json({ live: await lives.get(me.id, req.params.id) });
  });

  router.delete('/:id', async (req, res) => {
    const me = res.locals.user as Me;
    await lives.end(me.id, req.params.id);
    res.status(204).end();
  });

  router.post('/:id/viewers', async (req, res) => {
    const me = res.locals.user as Me;
    res.status(201).json(await lives.enter(me.id, req.params.id));
  });

  return router;
}
