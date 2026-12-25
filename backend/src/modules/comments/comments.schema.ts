// The rules of what the site may send about comments.
import { z } from 'zod';
import { AppError } from '../../core/errors.js';
import { makeCursor, readPage, type Page, type Place } from '../../core/page.js';
import { hasNoZero } from '../../core/user-rules.js';

const MAX_TEXT = 500;

export const commentRules = z.strictObject({
  text: z.string()
    .transform((text) => text.replaceAll('\r\n', '\n').trim()) // forms send a new line as two characters
    .pipe(z.string().max(MAX_TEXT).refine(hasNoZero))
    .default(''),
  parentId: z.uuid().optional(), // the comment or the reply that is answered
  mediaId: z.uuid().optional(), // the photo, uploaded before
}).refine(({ text, mediaId }) => text !== '' || mediaId !== undefined, { path: ['text'] }); // a comment is never empty
export type NewComment = z.infer<typeof commentRules>;

/** Comments are sorted by likes first, so their place in the list has one more number. */
export type LikedPlace = Place & { likes: number };
export type LikedPage = { limit: number; after: LikedPlace | null };

/** The cursor of the comments: the number of likes, a dot and the usual cursor. Example: 3.MjAyNi0w... */
export const makeLikedCursor = ({ likes, ...place }: LikedPlace) => `${likes}.${makeCursor(place)}`;

export function readLikedPage(query: { limit?: unknown; cursor?: unknown }): LikedPage {
  if (query.cursor === undefined) return { limit: readPage(query).limit, after: null };
  const [, likes, cursor] = /^(\d{1,9})\.(.+)$/.exec(String(query.cursor)) ?? [];
  const { limit, after }: Page = readPage({ limit: query.limit, cursor: cursor ?? '' }); // an empty cursor is refused there
  if (!after) throw new AppError(400, 'VALIDATION_ERROR', { cursor: 'INVALID' });
  return { limit, after: { ...after, likes: Number(likes) } };
}
