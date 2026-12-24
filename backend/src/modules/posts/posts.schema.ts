// The rules of what the site may send about posts.
import { z } from 'zod';
import { AppError } from '../../core/errors.js';
import { hasNoZero } from '../../core/user-rules.js';

const MAX_CAPTION = 2200;
const MAX_FILES = 10;

const caption = z.string()
  .transform((text) => text.replaceAll('\r\n', '\n').trim()) // forms send a new line as two characters
  .pipe(z.string().max(MAX_CAPTION).refine(hasNoZero));

const mediaIds = z.array(z.uuid()).min(1).max(MAX_FILES)
  .refine((ids) => new Set(ids).size === ids.length); // no file twice

export const createRules = z.strictObject({ caption: caption.default(''), mediaIds });
export type NewPost = z.infer<typeof createRules>;

/** partial(): a field that was not sent stays as it is. */
export const editRules = z.strictObject({ caption, mediaIds }).partial();
export type PostChanges = z.infer<typeof editRules>;

// The list of a profile comes in parts. The follows module has the same rules, but modules do not use each other.
const PAGE_SIZE = 10;
const pageRules = z.object({
  limit: z.coerce.number().int().min(1).max(PAGE_SIZE).default(PAGE_SIZE),
  cursor: z.string().optional(),
});

/** The last post of the previous part. */
export type Place = { date: Date; id: string };
export type Page = { limit: number; after: Place | null };

/** Reads ?limit=5&cursor=... */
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
export function makeCursor({ date, id }: Place): string {
  return Buffer.from(`${date.toISOString()}|${id}`).toString('base64url');
}

function readCursor(cursor: string): Place {
  const [dateText = '', id = ''] = Buffer.from(cursor, 'base64url').toString().split('|');
  const date = new Date(dateText);
  if (Number.isNaN(date.getTime()) || !z.uuid().safeParse(id).success) {
    throw new AppError(400, 'VALIDATION_ERROR', { cursor: 'INVALID' });
  }
  return { date, id };
}
