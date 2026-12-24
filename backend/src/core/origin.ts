// Protects from other sites: only our own site may ask the server to change something.
import type { RequestHandler } from 'express';
import { AppError } from './errors.js';

const readOnlyMethods = ['GET', 'HEAD', 'OPTIONS'];

export function checkOrigin(appOrigin: string): RequestHandler {
  return (req, _res, next) => {
    // The browser itself writes the Origin header. A page of another site cannot change it.
    if (!readOnlyMethods.includes(req.method) && req.get('Origin') !== appOrigin) {
      throw new AppError(403, 'BAD_ORIGIN');
    }
    next();
  };
}
