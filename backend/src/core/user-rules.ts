// The rules of a person's data. Registration and "Edit profile" share them.
import { z } from 'zod';
import type { PrismaClient } from '../generated/prisma/client.js';
import { AppError } from './errors.js';

/** PostgreSQL cannot store the character \0. */
export const hasNoZero = (text: string) => !text.includes('\0');

export const fullNameRule = z.string().trim().min(1).refine(hasNoZero);

// /api/users/suggestions is the address of a list, so nobody may have this name.
export const usernameRule = z.string().trim().toLowerCase().regex(/^[a-z0-9._]{3,30}$/)
  .refine((name) => name !== 'suggestions', { params: { reason: 'NOT_ALLOWED' } });

export const phoneRule = z.string().trim().regex(/^\+\d{8,15}$/);

type Unique = { username?: string; email?: string; phone?: string };

/** Stops the request when the username, the email or the phone belongs to someone else. `myId` is the user who asks. */
export async function refuseTaken(db: PrismaClient, { username, email, phone }: Unique, myId?: string): Promise<void> {
  const others = await db.user.findMany({
    // undefined means "any value" for Prisma, so only the sent fields may take part.
    where: { OR: [username && { username }, email && { email }, phone && { phone }].filter((part) => !!part), NOT: { id: myId ?? '' } },
    select: { username: true, email: true, phone: true },
  });

  const fields: Record<string, string> = {};
  for (const other of others) {
    if (other.username === username) fields.username = 'USERNAME_TAKEN';
    if (other.email === email) fields.email = 'EMAIL_TAKEN';
    if (other.phone === phone) fields.phone = 'PHONE_TAKEN';
  }
  if (Object.keys(fields).length > 0) throw new AppError(409, 'CONFLICT', fields);
}
