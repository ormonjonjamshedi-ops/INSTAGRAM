// Что можно прислать в адресах подписок и как списки делятся на страницы.
import { z } from 'zod';
import { AppError } from '../../core/errors.js';

const PAGE_SIZE = 10;

/** Место, где закончилась прошлая страница: дата и id её последней строки. */
export type Place = { date: Date; id: string };
export type Page = { limit: number; after: Place | null };

const pageRules = z.object({
  limit: z.coerce.number().int().min(1).max(PAGE_SIZE).default(PAGE_SIZE),
  cursor: z.string().optional(),
});

/** Читает ?limit=5&cursor=... из адреса. */
export function readPage(query: unknown): Page {
  const result = pageRules.safeParse(query);
  if (!result.success) {
    const name = String(result.error.issues[0]?.path[0]);
    throw new AppError(400, 'VALIDATION_ERROR', { [name]: 'INVALID' });
  }
  const { limit, cursor } = result.data;
  return { limit, after: cursor === undefined ? null : readCursor(cursor) };
}

/** Прячет дату и id в одну строку, которую сайт пришлёт за следующей страницей. */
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

const privacyRules = z.strictObject({ isPrivate: z.boolean() });

/** Читает { isPrivate: true } из тела запроса. */
export function readPrivacy(body: unknown): boolean {
  const result = privacyRules.safeParse(body);
  if (!result.success) throw new AppError(400, 'VALIDATION_ERROR', { isPrivate: 'INVALID' });
  return result.data.isPrivate;
}
