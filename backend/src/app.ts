// Builds the server and tells it which code answers which address.
import express, { type Express } from 'express';
import { errorHandler, notFound } from './core/errors.js';
import { prisma } from './core/prisma.js';
import { healthRoutes } from './modules/health/health.routes.js';

export function createApp(db = prisma()): Express {
  const app = express();
  app.disable('x-powered-by'); // do not tell visitors which framework we use

  // Every new feature adds its own line here.
  app.use('/api/health', healthRoutes(db));

  // These two stay last: they run when nothing above has answered.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
