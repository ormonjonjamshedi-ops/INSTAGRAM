// Long lists come in parts: ?limit=5&cursor=... Every list reads its address here.
import { z } from 'zod';
import { AppError } from './errors.js';

const PAGE_SIZE = 10;

/** The place where the last part ended: the date and the id of its last row. */
export type Place = { date: Date; id: string };
export type Page = { limit: number; after: Place | null };

const pageRules = z.object({
  limit: z.coerce.number().int().min(1).max(PAGE_SIZE).default(PAGE_SIZE),
  cursor: z.string().optional(),
});

/** Reads ?limit=5&cursor=... from the address. */
export function readPage(query: unknown): Page {
  const result = pageRules.safeParse(query);
  if (!result.success) {
    const name = String(result.error.issues[0]?.path[0]);
    throw new AppError(400, 'VALIDATION_ERROR', { [name]: 'INVALID' });
  }
  const { limit, cursor } = result.data;
  return { limit, after: cursor === undefined ? null : readCursor(cursor) };
}

/** Hides the date and the id in one text. The site sends it back to get the next part. */
export function makeCursor(place: Place): string {
  return Buffer.from(`${place.date.toISOString()}|${place.id}`).toString('base64url');
}

function readCursor(cursor: string): Place {
  const [dateText = '', id = ''] = Buffer.from(cursor, 'base64url').toString().split('|');
  const date = new Date(dateText);
  if (Number.isNaN(date.getTime()) || !z.uuid().safeParse(id).success) {
    throw new AppError(400, 'VALIDATION_ERROR', { cursor: 'INVALID' });
  }
  return { date, id };
}
