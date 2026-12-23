import type { ErrorRequestHandler, RequestHandler } from 'express';

/** Throw this from a service: the middleware turns it into `{ error: { code, fields } }`. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly fields?: Record<string, string>,
  ) {
    super(code);
  }
}

export const notFound: RequestHandler = () => {
  throw new AppError(404, 'NOT_FOUND');
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof AppError) {
    res.status(error.status).json({ error: { code: error.code, fields: error.fields } });
    return;
  }
  // Only the name: messages can carry connection details or user data.
  console.error('Unexpected error:', (error as Error).name);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR' } });
};
