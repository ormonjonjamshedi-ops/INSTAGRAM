// The rules of what the site may send about goods.
import { z } from 'zod';
import { hasNoZero } from '../../core/user-rules.js';
import { captionRule, mediaIdsRule } from '../posts/posts.schema.js';

const MAX_TITLE = 100;
const MAX_PRICE = 999_999_999; // 9 999 999.99

const title = z.string().trim().min(1).max(MAX_TITLE).refine(hasNoZero);
/** The price in hundredths: 12.50 is 1250. A fraction would lose its last digits. */
const priceCents = z.number().int().min(1).max(MAX_PRICE);
const currency = z.enum(['TJS', 'RUB', 'USD']);

const fields = { title, priceCents, currency, mediaIds: mediaIdsRule };
export const createRules = z.strictObject({ ...fields, caption: captionRule.default('') });
export type NewProduct = z.infer<typeof createRules>;

/** partial(): a field that was not sent stays as it is. */
export const editRules = z.strictObject({ ...fields, caption: captionRule }).partial();
export type ProductChanges = z.infer<typeof editRules>;

export const soldRules = z.strictObject({ isSold: z.boolean() });
export const sellerRules = z.strictObject({ isSeller: z.boolean() });
