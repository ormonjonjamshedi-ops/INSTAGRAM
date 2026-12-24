// The rules of "Edit profile", the photo and the deletion of the account.
import { z } from 'zod';
import { fullNameRule, hasNoZero, phoneRule, usernameRule } from '../../core/user-rules.js';

const MAX_BIO = 150;
const today = () => new Date().toISOString().slice(0, 10); // for example 2026-12-24

const bio = z.string()
  .transform((text) => text.replaceAll('\r\n', '\n').trim()) // forms send a new line as two characters
  .pipe(z.string().max(MAX_BIO).refine(hasNoZero));

const birthDate = z.iso.date()
  .refine((date) => date >= '1900-01-01')
  .refine((date) => date <= today(), { params: { reason: 'IN_FUTURE' } });

// partial(): a request may change only one field. strictObject refuses the rest, for example the email.
export const editRules = z.strictObject({
  fullName: fullNameRule,
  username: usernameRule,
  phone: phoneRule,
  bio,
  birthDate: birthDate.nullable(),
  phoneVisible: z.boolean(),
}).partial();

export const avatarRules = z.strictObject({ mediaId: z.string().min(1).refine(hasNoZero) });

export const deleteRules = z.strictObject({ password: z.string().min(1) });
