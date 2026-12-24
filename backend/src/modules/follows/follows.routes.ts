// Адреса подписок. Сами правила лежат в follows.service.ts.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import { AppError } from '../../core/errors.js';
import { readPage } from '../../core/page.js';
import { hasNoZero } from '../../core/user-rules.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { readPrivacy } from './follows.schema.js';
import {
  acceptRequest,
  follow,
  getPrivacy,
  listPeople,
  listRequests,
  listSuggestions,
  rejectRequest,
  removeFollower,
  setPrivacy,
  unfollow,
} from './follows.service.js';

/** Всё, что начинается с /api/users. */
export function followRoutes(db: PrismaClient): Router {
  const router = Router();

  router.put('/:id/follow', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    const followState = await follow(db, me.id, fromAddress(req.params.id));
    res.json({ followState });
  });

  router.delete('/:id/follow', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    await unfollow(db, me.id, fromAddress(req.params.id));
    res.status(204).end();
  });

  router.get('/suggestions', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json(await listSuggestions(db, me.id, readPage(req.query)));
  });

  // Два одинаковых адреса: /:username/followers и /:username/following.
  for (const side of ['followers', 'following'] as const) {
    router.get(`/:username/${side}`, requireUser(db), async (req, res) => {
      const me = res.locals.user as Me;
      const list = await listPeople(db, me.id, fromAddress(req.params.username), side, readPage(req.query));
      res.set('Cache-Control', 'no-store').json(list);
    });
  }

  return router;
}

/** Запросы ко мне: всё, что начинается с /api/me/follow-requests. */
export function followRequestRoutes(db: PrismaClient): Router {
  const router = Router();

  router.get('/', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json(await listRequests(db, me.id, readPage(req.query)));
  });

  router.post('/:userId/accept', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    await acceptRequest(db, me.id, fromAddress(req.params.userId));
    res.status(204).end();
  });

  router.post('/:userId/reject', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    await rejectRequest(db, me.id, fromAddress(req.params.userId));
    res.status(204).end();
  });

  return router;
}

/** Открыт мой аккаунт или закрыт: /api/me/privacy. */
export function privacyRoutes(db: PrismaClient): Router {
  const router = Router();

  router.get('/', requireUser(db), async (_req, res) => {
    const me = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json({ isPrivate: await getPrivacy(db, me.id) });
  });

  router.put('/', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    const isPrivate = readPrivacy(req.body);
    await setPrivacy(db, me.id, isPrivate);
    res.json({ isPrivate });
  });

  return router;
}

/** Мои подписчики: /api/me/followers. */
export function myFollowerRoutes(db: PrismaClient): Router {
  const router = Router();

  router.delete('/:userId', requireUser(db), async (req, res) => {
    const me = res.locals.user as Me;
    await removeFollower(db, me.id, fromAddress(req.params.userId));
    res.status(204).end();
  });

  return router;
}

/** Берёт id или имя из адреса. Символ \0 база не принимает, значит такого человека нет. */
function fromAddress(part: unknown): string {
  const text = String(part);
  if (!hasNoZero(text)) throw new AppError(404, 'NOT_FOUND');
  return text;
}
