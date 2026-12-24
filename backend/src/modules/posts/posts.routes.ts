// /api/posts: make a post, look at a post.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import { check } from '../../core/check.js';
import { AppError } from '../../core/errors.js';
import { hasNoZero } from '../../core/user-rules.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { createRules } from './posts.schema.js';
import { createPost, getPost } from './posts.service.js';

export function postRoutes(db: PrismaClient): Router {
  const router = Router();
  router.use(requireUser(db));

  router.post('/', async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.status(201).json({ post: await createPost(db, myId, check(createRules, req.body)) });
  });

  router.get('/:id', async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json({ post: await getPost(db, myId, readId(req.params.id)) });
  });

  return router;
}

/** The database cannot search for the character \0, so there is no such post. */
function readId(id: string): string {
  if (!hasNoZero(id)) throw new AppError(404, 'NOT_FOUND');
  return id;
}
