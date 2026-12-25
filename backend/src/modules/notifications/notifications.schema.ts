// The rules of what the site may send about notifications.
import { z } from 'zod';
import { AppError } from '../../core/errors.js';
import { readPage } from '../../core/page.js';

export const seenRules = z.strictObject({ until: z.iso.datetime().transform((text) => new Date(text)) });

/**
 * The place of a notification in the list. The list is made of four tables, so a date and one id are not enough:
 * `table` is the number of the table, `ids` is the key of the row in it (a like has two ids, a comment has one).
 */
export type Spot = { date: Date; table: number; ids: string[] };
export type SpotPage = { limit: number; after: Spot | null };

/** How many ids the key of a row has: likes of posts, likes of comments, comments, follows. */
const KEY_LENGTHS = [2, 2, 1, 1];

export const makeSpotCursor = ({ date, table, ids }: Spot) =>
  Buffer.from([date.toISOString(), table, ...ids].join('|')).toString('base64url');

export function readSpotPage(query: { limit?: unknown; cursor?: unknown }): SpotPage {
  const { limit } = readPage({ limit: query.limit });
  return { limit, after: query.cursor === undefined ? null : readSpot(String(query.cursor)) };
}

function readSpot(cursor: string): Spot {
  const [dateText = '', table = '', ...ids] = Buffer.from(cursor, 'base64url').toString().split('|');
  const date = new Date(dateText);
  const isRight = !Number.isNaN(date.getTime()) && /^[0-3]$/.test(table) && ids.length === KEY_LENGTHS[Number(table)]
    && ids.every((id) => z.uuid().safeParse(id).success);
  if (!isRight) throw new AppError(400, 'VALIDATION_ERROR', { cursor: 'INVALID' });
  return { date, table: Number(table), ids };
}
