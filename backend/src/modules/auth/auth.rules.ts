// The rules for everything a visitor sends to /api/auth.
import { z } from 'zod';
import { AppError } from '../../core/errors.js';

const MIN_PASSWORD = 8;

const email = z.string().trim().toLowerCase().pipe(z.email());
const newPassword = z.string().min(MIN_PASSWORD);

// strictObject refuses fields we do not know, for example role: "ADMIN".
export const registerRules = z.strictObject({
  fullName: z.string().trim().min(1).refine((name) => !name.includes('\0')), // PostgreSQL cannot store \0
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._]{3,30}$/),
  phone: z.string().trim().regex(/^\+\d{8,15}$/),
  email,
  password: newPassword,
});

export const loginRules = z.strictObject({ email: z.string().min(1), password: z.string().min(1) });

export const changePasswordRules = z.strictObject({ currentPassword: z.string().min(1), newPassword });

/** The email in the form we store, or null when it cannot be an email. */
export function cleanEmail(text: string): string | null {
  return email.safeParse(text).data ?? null;
}

/** Returns the checked data or stops the request with the list of bad fields. */
export function check<T>(rules: z.ZodType<T>, body: unknown): T {
  const data = (body ?? {}) as Record<string, unknown>;
  const result = rules.safeParse(data);
  if (result.success) return result.data;

  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys) fields[key] = 'INVALID';
      continue;
    }
    const name = String(issue.path[0]);
    const value = data[name];
    const isEmpty = value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
    if (isEmpty) fields[name] = 'REQUIRED';
    else fields[name] = issue.code === 'too_small' ? 'TOO_SHORT' : 'INVALID';
  }
  throw new AppError(400, 'VALIDATION_ERROR', fields);
}
