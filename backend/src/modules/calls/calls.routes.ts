// /api/calls: the calls that go on. /api/conversations/<id>/call: begin one.
import { Router } from 'express';
import { z } from 'zod';
import { requireUser, type Me } from '../../core/auth.js';
import { check } from '../../core/check.js';
import { AppError } from '../../core/errors.js';
import { hasNoZero } from '../../core/user-rules.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { Calls } from './calls.service.js';

const startRules = z.strictObject({ kind: z.enum(['VOICE', 'VIDEO']) });

/** Without `calls` (no keys of LiveKit) the site hides the buttons. */
export function callRoutes(db: PrismaClient, calls?: Calls): Router {
  const router = Router();
  router.use(requireUser(db));

  router.get('/', async (_req, res) => {
    const me = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json({ enabled: calls !== undefined, items: calls ? await calls.list(me.id) : [] });
  });

  router.post('/:id/join', async (req, res) => {
    res.set('Cache-Control', 'no-store').status(200).json(await needed(calls).join(whoAsks(res.locals), req.params.id));
  });

  router.post('/:id/decline', async (req, res) => {
    await needed(calls).decline(whoAsks(res.locals).id, req.params.id);
    res.status(204).end();
  });

  router.delete('/:id/me', async (req, res) => {
    await needed(calls).leave(whoAsks(res.locals).id, req.params.id);
    res.status(204).end();
  });

  return router;
}

export function startCallRoutes(db: PrismaClient, calls?: Calls): Router {
  const router = Router();
  router.post('/:id/call', requireUser(db), async (req, res) => {
    const id = String(req.params.id);
    if (!hasNoZero(id)) throw new AppError(404, 'NOT_FOUND');
    const { kind } = check(startRules, req.body);
    res.set('Cache-Control', 'no-store').status(201).json(await needed(calls).start(whoAsks(res.locals), id, kind));
  });
  return router;
}

const whoAsks = ({ user, tokenHash }: Record<string, unknown>) => ({ id: (user as Me).id, tokenHash: tokenHash as string });

function needed(calls: Calls | undefined): Calls {
  if (!calls) throw new AppError(503, 'CALLS_UNAVAILABLE');
  return calls;
}
