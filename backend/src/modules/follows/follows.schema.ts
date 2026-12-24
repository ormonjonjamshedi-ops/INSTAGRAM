// Что можно прислать в адресах подписок.
import { z } from 'zod';
import { AppError } from '../../core/errors.js';

const privacyRules = z.strictObject({ isPrivate: z.boolean() });

/** Читает { isPrivate: true } из тела запроса. */
export function readPrivacy(body: unknown): boolean {
  const result = privacyRules.safeParse(body);
  if (!result.success) throw new AppError(400, 'VALIDATION_ERROR', { isPrivate: 'INVALID' });
  return result.data.isPrivate;
}
