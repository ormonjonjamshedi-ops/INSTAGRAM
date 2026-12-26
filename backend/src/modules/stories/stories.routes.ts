// /api/stories: the row, one story and its viewers. /api/users/<name>/stories: the stories of one person.
// /api/me/stories/archive: my old stories.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import { check } from '../../core/check.js';
import { AppError } from '../../core/errors.js';
import { readPage } from '../../core/page.js';
import { hasNoZero } from '../../core/user-rules.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { storyRules } from './stories.schema.js';
import { createStory, deleteStory, getStoriesOf, likeStory, listArchive, listRow, listViewers, watchStory } from './stories.service.js';

export function storyRoutes(db: PrismaClient): Router {
  const router = Router();
  router.use(requireUser(db));

  router.get('/', async (_req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json({ items: await listRow(db, myId) });
  });

  router.post('/', async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    const { mediaId } = check(storyRules, req.body);
    res.status(201).json({ story: await createStory(db, myId, mediaId) });
  });

  router.put('/:id/view', async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    await watchStory(db, myId, readId(req.params.id));
    res.status(204).end();
  });

  router.put('/:id/like', async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    await likeStory(db, myId, readId(req.params.id), true);
    res.status(204).end();
  });

  router.delete('/:id/like', async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    await likeStory(db, myId, readId(req.params.id), false);
    res.status(204).end();
  });

  router.get('/:id/viewers', async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    const list = await listViewers(db, myId, readId(req.params.id), readPage(req.query));
    res.set('Cache-Control', 'no-store').json(list);
  });

  router.delete('/:id', async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    await deleteStory(db, myId, readId(req.params.id));
    res.status(204).end();
  });

  return router;
}

export function myStoryRoutes(db: PrismaClient): Router {
  const router = Router();
  router.get('/archive', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json(await listArchive(db, myId, readPage(req.query)));
  });
  return router;
}

export function userStoryRoutes(db: PrismaClient): Router {
  const router = Router();
  router.get('/:username/stories', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json({ group: await getStoriesOf(db, myId, String(req.params.username)) });
  });
  return router;
}

/** The database cannot search for the character \0, so there is no such story. */
function readId(part: unknown): string {
  const id = String(part);
  if (!hasNoZero(id)) throw new AppError(404, 'NOT_FOUND');
  return id;
}
