// /api/search: people, hashtags and the popular posts.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import { readPage } from '../../core/page.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { readPeoplePage, readTag, readText } from './search.schema.js';
import { findPeople, findTags, listExplore, listTagPosts } from './search.service.js';

export function searchRoutes(db: PrismaClient): Router {
  const router = Router();
  router.use(requireUser(db));
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/people', async (req, res) => {
    const me = res.locals.user as Me;
    res.json(await findPeople(db, me.id, readText(req.query.q), readPeoplePage(req.query)));
  });

  router.get('/tags', async (req, res) => {
    const me = res.locals.user as Me;
    res.json(await findTags(db, me.id, readTag(req.query.q)));
  });

  router.get('/tags/:name/posts', async (req, res) => {
    const me = res.locals.user as Me;
    res.json(await listTagPosts(db, me.id, readTag(req.params.name), readPage(req.query)));
  });

  router.get('/explore', async (_req, res) => {
    const me = res.locals.user as Me;
    res.json(await listExplore(db, me.id));
  });

  return router;
}
