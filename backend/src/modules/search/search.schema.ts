// The rules of what the site may ask the search.
import { z } from 'zod';
import { AppError } from '../../core/errors.js';
import { readPage } from '../../core/page.js';
import { hasNoZero } from '../../core/user-rules.js';
import { sameSpelling } from '../posts/hashtags.js';

const textRule = z.string().trim().min(1).max(100).refine(hasNoZero);

/** The place in the list of people. group 0 = the username starts with the text, 1 = all the others. */
export type PeoplePlace = { group: number; username: string };
export type PeoplePage = { limit: number; after: PeoplePlace | null };

/** Reads the text of ?q=... */
export function readText(text: unknown): string {
  const result = textRule.safeParse(text);
  if (!result.success) throw new AppError(400, 'VALIDATION_ERROR', { q: 'INVALID' });
  return result.data.normalize('NFC');
}

/** "#Душанбе" and "душанбе" are the same hashtag. */
export function readTag(text: unknown): string {
  return sameSpelling(readText(typeof text === 'string' ? text.trim().replace(/^#/, '') : text));
}

export function readPeoplePage({ limit, cursor }: { limit?: unknown; cursor?: unknown }): PeoplePage {
  return { limit: readPage({ limit }).limit, after: cursor === undefined ? null : readPlace(cursor) };
}

export function makePeopleCursor({ group, username }: PeoplePlace): string {
  return Buffer.from(`${group}|${username}`).toString('base64url');
}

function readPlace(cursor: unknown): PeoplePlace {
  const [, group, username] = /^([01])\|([a-z0-9._]+)$/.exec(Buffer.from(String(cursor), 'base64url').toString()) ?? [];
  if (!username) throw new AppError(400, 'VALIDATION_ERROR', { cursor: 'INVALID' });
  return { group: Number(group), username };
}
