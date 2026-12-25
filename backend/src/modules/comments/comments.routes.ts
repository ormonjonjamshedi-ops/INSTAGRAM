// /api/posts/<id>/comments: the comments of a post. /api/comments/<id>: one comment and its replies.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import { check } from '../../core/check.js';
import { AppError } from '../../core/errors.js';
import { readPage } from '../../core/page.js';
import { hasNoZero } from '../../core/user-rules.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { commentRules, readLikedPage } from './comments.schema.js';
import { addComment, deleteComment, likeComment, listComments, listReplies, unlikeComment } from './comments.service.js';

export function postCommentRoutes(db: PrismaClient): Router {
  const router = Router();

  router.get('/:id/comments', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    const list = await listComments(db, myId, readId(req.params.id), readLikedPage(req.query));
    res.set('Cache-Control', 'no-store').json(list);
  });

  router.post('/:id/comments', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    const comment = await addComment(db, myId, readId(req.params.id), check(commentRules, req.body));
    res.status(201).json({ comment });
  });

  return router;
}

export function commentRoutes(db: PrismaClient): Router {
  const router = Router();

  router.get('/:id/replies', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    const list = await listReplies(db, myId, readId(req.params.id), readPage(req.query));
    res.set('Cache-Control', 'no-store').json(list);
  });

  router.delete('/:id', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    await deleteComment(db, myId, readId(req.params.id));
    res.status(204).end();
  });

  router.put('/:id/like', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    await likeComment(db, myId, readId(req.params.id));
    res.status(204).end();
  });

  router.delete('/:id/like', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    const id = String(req.params.id);
    if (hasNoZero(id)) await unlikeComment(db, myId, id);
    res.status(204).end();
  });

  return router;
}

/** The database cannot search for the character \0, so there is no such post or comment. */
function readId(part: unknown): string {
  const id = String(part);
  if (!hasNoZero(id)) throw new AppError(404, 'NOT_FOUND');
  return id;
}
