// The rules for everything a visitor sends to /api/auth.
import { z } from 'zod';
import { fullNameRule, phoneRule, usernameRule } from '../../core/user-rules.js';

const MIN_PASSWORD = 8;

export const emailRule = z.string().trim().toLowerCase().pipe(z.email());
export const newPassword = z.string().min(MIN_PASSWORD);

// strictObject refuses fields we do not know, for example role: "ADMIN".
export const registerRules = z.strictObject({
  fullName: fullNameRule,
  username: usernameRule,
  phone: phoneRule,
  email: emailRule,
  password: newPassword,
});

export const loginRules = z.strictObject({ email: z.string().min(1), password: z.string().min(1) });

export const changePasswordRules = z.strictObject({ currentPassword: z.string().min(1), newPassword });

/** The email in the form we store, or null when it cannot be an email. */
export function cleanEmail(text: string): string | null {
  return emailRule.safeParse(text).data ?? null;
}
