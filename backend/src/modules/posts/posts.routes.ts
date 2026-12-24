// /api/posts: one post. /api/users/<username>/posts: the posts of a person.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import { check } from '../../core/check.js';
import { AppError } from '../../core/errors.js';
import { readPage } from '../../core/page.js';
import { hasNoZero } from '../../core/user-rules.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { createRules, editRules } from './posts.schema.js';
import { createPost, deletePost, editPost, getPost, listPosts } from './posts.service.js';

export function postRoutes(db: PrismaClient): Router {
  const router = Router();

  router.post('/', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.status(201).json({ post: await createPost(db, myId, check(createRules, req.body)) });
  });

  router.get('/:id', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json({ post: await getPost(db, myId, readId(req.params.id)) });
  });

  router.patch('/:id', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.json({ post: await editPost(db, myId, readId(req.params.id), check(editRules, req.body)) });
  });

  router.delete('/:id', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    await deletePost(db, myId, readId(req.params.id));
    res.status(204).end();
  });

  return router;
}

export function userPostRoutes(db: PrismaClient): Router {
  const router = Router();
  router.get('/:username/posts', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    const list = await listPosts(db, myId, String(req.params.username), readPage(req.query));
    res.set('Cache-Control', 'no-store').json(list);
  });

  return router;
}

/** The database cannot search for the character \0, so there is no such post. */
function readId(part: unknown): string {
  const id = String(part);
  if (!hasNoZero(id)) throw new AppError(404, 'NOT_FOUND');
  return id;
}
