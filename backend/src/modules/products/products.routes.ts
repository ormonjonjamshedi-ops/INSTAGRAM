// /api/products: the shop. A product is opened, deleted, liked and reported as a post: /api/posts/<id>.
import { Router } from 'express';
import { requireUser, type Me } from '../../core/auth.js';
import { check } from '../../core/check.js';
import { AppError } from '../../core/errors.js';
import { readPage } from '../../core/page.js';
import { hasNoZero } from '../../core/user-rules.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { createRules, editRules, sellerRules, soldRules } from './products.schema.js';
import { createProduct, editProduct, listProducts, listSuggested, setSeller, setSold } from './products.service.js';

export function productRoutes(db: PrismaClient): Router {
  const router = Router();
  router.use(requireUser(db));

  router.post('/', async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.status(201).json({ post: await createProduct(db, myId, check(createRules, req.body)) });
  });

  router.get('/suggested', async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json(await listSuggested(db, myId, readPage(req.query)));
  });

  router.patch('/:id', async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.json({ post: await editProduct(db, myId, readId(req.params.id), check(editRules, req.body)) });
  });

  router.put('/:id/sold', async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.json({ post: await setSold(db, myId, readId(req.params.id), check(soldRules, req.body).isSold) });
  });

  return router;
}

export function userProductRoutes(db: PrismaClient): Router {
  const router = Router();
  router.get('/:username/products', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    res.set('Cache-Control', 'no-store').json(await listProducts(db, myId, String(req.params.username), readPage(req.query)));
  });
  return router;
}

/** Am I a seller: /api/me/seller. */
export function sellerRoutes(db: PrismaClient): Router {
  const router = Router();
  router.put('/', requireUser(db), async (req, res) => {
    const { id: myId } = res.locals.user as Me;
    const { isSeller } = check(sellerRules, req.body);
    await setSeller(db, myId, isSeller);
    res.json({ isSeller });
  });
  return router;
}

/** The database cannot search for the character \0, so there is no such product. */
function readId(id: string): string {
  if (!hasNoZero(id)) throw new AppError(404, 'NOT_FOUND');
  return id;
}
