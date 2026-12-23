import express, { type Express } from 'express';
import { errorHandler, notFound } from './core/errors.js';
import { prisma } from './core/prisma.js';
import { healthRoutes } from './modules/health/health.routes.js';

/** New modules are connected here, before `notFound`. */
export function createApp(db = prisma()): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api/health', healthRoutes(db));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
