// All errors leave the server in one shape: { "error": { "code": "NOT_FOUND" } }
import type { ErrorRequestHandler, RequestHandler } from 'express';

/** An error we expect. Example: throw new AppError(404, 'NOT_FOUND') */
export class AppError extends Error {
  status: number;
  code: string;
  fields?: Record<string, string>;

  constructor(status: number, code: string, fields?: Record<string, string>) {
    super(code);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/** Runs when no route has this address. */
export const notFound: RequestHandler = () => {
  throw new AppError(404, 'NOT_FOUND');
};

/** Runs after any error and sends the answer to the browser. */
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof AppError) {
    res.status(error.status).json({ error: { code: error.code, fields: error.fields } });
    return;
  }

  // An error we did not expect. Log only its name: the message may contain private data.
  console.error('Unexpected error:', (error as Error).name);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR' } });
};
