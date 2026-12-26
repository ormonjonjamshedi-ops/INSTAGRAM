// The rules of what the site may send about conversations and messages.
import { z } from 'zod';
import { check } from '../../core/check.js';
import { hasNoZero } from '../../core/user-rules.js';

const MAX_TEXT = 1000;
const MAX_NUMBER = 2_147_483_647; // the biggest number that the database can keep in this column

export const openRules = z.strictObject({ userId: z.uuid() });

const id = z.uuid(); // the site makes it, so the same message sent twice is written once
const text = z.string()
  .transform((typed) => typed.replaceAll('\r\n', '\n').trim()) // forms send a new line as two characters
  .pipe(z.string().min(1).max(MAX_TEXT).refine(hasNoZero));

/** A message is a text, a file, a post, a story with or without a text, or a copy of another message. */
export const messageRules = z.union([
  z.strictObject({ id, text }),
  z.strictObject({ id, mediaId: z.uuid(), isOnce: z.boolean().optional() }), // isOnce: every person can open it only once
  z.strictObject({ id, postId: z.uuid() }),
  z.strictObject({ id, storyId: z.uuid(), text: text.optional() }),
  z.strictObject({ id, forwardId: z.uuid() }),
]);
export type NewMessage = z.infer<typeof messageRules>;

export const openOnceRules = z.strictObject({ openId: z.uuid() });

/** Exactly one emoji, also a long one like 👨‍👩‍👧. */
export const reactionRules = z.strictObject({ emoji: z.string().regex(/^\p{RGI_Emoji}$/v) });

const groupName = z.string()
  .transform((typed) => typed.trim().replace(/\s+/g, ' ')) // the name is one line
  .pipe(z.string().min(1).max(50).refine(hasNoZero));
const people = z.array(z.uuid()).min(1).max(100); // the limit of a group is checked later, it has its own answer

export const groupRules = z.strictObject({ id, name: groupName, userIds: people, mediaId: z.uuid().optional() });
export type NewGroup = z.infer<typeof groupRules>;

export const groupEditRules = z.strictObject({ name: groupName.optional(), mediaId: z.uuid().nullable().optional() });
export type GroupEdit = z.infer<typeof groupEditRules>;

export const membersRules = z.strictObject({ userIds: people });

export const readRules = z.strictObject({ number: z.number().int().min(1).max(MAX_NUMBER) });

/** Lists go from new to old. `before` is the number of the last message that the site already has. */
const beforeRule = z.coerce.number().int().min(1).max(MAX_NUMBER).optional();
export type Box = 'main' | 'requests';

const boxRules = z.object({ box: z.enum(['main', 'requests']), before: beforeRule });
export const readBox = (query: unknown) => check<z.infer<typeof boxRules>>(boxRules, query);

const partRules = z.object({ before: beforeRule });
export const readPart = (query: unknown) => check<z.infer<typeof partRules>>(partRules, query);
