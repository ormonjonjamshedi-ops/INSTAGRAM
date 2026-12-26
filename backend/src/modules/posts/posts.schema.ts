// The rules of what the site may send about posts.
import { z } from 'zod';
import { hasNoZero } from '../../core/user-rules.js';

const MAX_CAPTION = 2200;
const MAX_FILES = 10;

export const captionRule = z.string()
  .transform((text) => text.replaceAll('\r\n', '\n').trim()) // forms send a new line as two characters
  .pipe(z.string().max(MAX_CAPTION).refine(hasNoZero));

export const mediaIdsRule = z.array(z.uuid()).min(1).max(MAX_FILES)
  .refine((ids) => new Set(ids).size === ids.length); // no file twice

export const createRules = z.strictObject({ caption: captionRule.default(''), mediaIds: mediaIdsRule });
export type NewPost = z.infer<typeof createRules>;

/** partial(): a field that was not sent stays as it is. */
export const editRules = z.strictObject({ caption: captionRule, mediaIds: mediaIdsRule }).partial();
export type PostChanges = z.infer<typeof editRules>;
