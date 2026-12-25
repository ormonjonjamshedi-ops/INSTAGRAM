// The rules of what the site may send about conversations and messages.
import { z } from 'zod';
import { check } from '../../core/check.js';
import { hasNoZero } from '../../core/user-rules.js';

const MAX_TEXT = 1000;
const MAX_NUMBER = 2_147_483_647; // the biggest number that the database can keep in this column

export const openRules = z.strictObject({ userId: z.uuid() });

export const messageRules = z.strictObject({
  id: z.uuid(), // the site makes it, so the same message sent twice is written once
  text: z.string()
    .transform((text) => text.replaceAll('\r\n', '\n').trim()) // forms send a new line as two characters
    .pipe(z.string().min(1).max(MAX_TEXT).refine(hasNoZero)),
});
export type NewMessage = z.infer<typeof messageRules>;

export const readRules = z.strictObject({ number: z.number().int().min(1).max(MAX_NUMBER) });

/** Lists go from new to old. `before` is the number of the last message that the site already has. */
const beforeRule = z.coerce.number().int().min(1).max(MAX_NUMBER).optional();
export type Box = 'main' | 'requests';

const boxRules = z.object({ box: z.enum(['main', 'requests']), before: beforeRule });
export const readBox = (query: unknown) => check<z.infer<typeof boxRules>>(boxRules, query);

const partRules = z.object({ before: beforeRule });
export const readPart = (query: unknown) => check<z.infer<typeof partRules>>(partRules, query);
