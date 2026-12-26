// The rules of what the site may send about ads.
import { z } from 'zod';
import { AppError } from '../../core/errors.js';

export const adRules = z.strictObject({ days: z.literal([1, 3, 7]) });

const placeRule = z.enum(['feed', 'reels']);
export type AdPlace = z.infer<typeof placeRule>;

/** Reads ?place=feed or ?place=reels from the address. */
export function readAdPlace(query: { place?: unknown }): AdPlace {
  const { data } = placeRule.safeParse(query.place);
  if (!data) throw new AppError(400, 'VALIDATION_ERROR', { place: 'INVALID' });
  return data;
}
