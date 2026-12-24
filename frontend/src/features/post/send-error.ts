// Why did the server not take the post? The forms show their own text for every reason.
import { ApiError } from '../../shared/api/client';

export type Reason = 'noAnswer' | 'badFiles' | 'failed';

export function reasonOf(error: Error | null): Reason | null {
  if (!error) return null;
  if (!(error instanceof ApiError)) return 'failed';
  if (error.code === 'NO_ANSWER') return 'noAnswer';
  return error.fields.mediaIds ? 'badFiles' : 'failed';
}
