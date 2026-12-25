// The forgotten password: makes the secret link and changes the password by it.
import { createHash, randomBytes } from 'node:crypto';
import { AppError } from '../../core/errors.js';
import { hashPassword } from '../../core/password.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { closeLines } from '../live/live.hub.js';

const LINK_LIFE = 30 * 60 * 1000; // 30 minutes
const HOUR = 60 * 60 * 1000;
const MAX_MAILS = 3; // for one account in an hour
const DEMO_EMAIL = '@lahza.example'; // the demo people have no mailbox

/** Returns the token of a new link. null: no such account, a banned or a demo one, or too many mails. */
export async function createResetToken(db: PrismaClient, email: string): Promise<string | null> {
  if (email.endsWith(DEMO_EMAIL)) return null;

  return db.$transaction(async (tx) => {
    // The row is locked, so requests at the same moment are counted one after another.
    const [user] = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "User" WHERE "email" = ${email} AND "bannedAt" IS NULL FOR NO KEY UPDATE`;
    if (!user) return null;

    const now = new Date();
    await tx.passwordReset.deleteMany({ where: { userId: user.id, createdAt: { lte: new Date(now.getTime() - HOUR) } } });
    if ((await tx.passwordReset.count({ where: { userId: user.id } })) >= MAX_MAILS) return null;

    await tx.passwordReset.updateMany({ where: { userId: user.id, expiresAt: { gt: now } }, data: { expiresAt: now } }); // only the last link works
    const token = randomBytes(32).toString('base64url');
    await tx.passwordReset.create({ data: { tokenHash: hash(token), userId: user.id, expiresAt: new Date(now.getTime() + LINK_LIFE) } });
    return token;
  });
}

/** Sets the new password, ends all sessions and opens a locked account. The link does not work a second time. */
export async function resetPassword(db: PrismaClient, token: string, newPassword: string): Promise<void> {
  const works = () => ({ tokenHash: hash(token), expiresAt: { gt: new Date() }, user: { bannedAt: null } });
  const link = await db.passwordReset.findFirst({ where: works(), select: { userId: true } });
  if (!link) throw new AppError(400, 'RESET_LINK_INVALID');
  const { userId } = link;
  const passwordHash = await hashPassword(newPassword);

  await db.$transaction(async (tx) => {
    // Of two requests with one link only the first finds it still working.
    const { count } = await tx.passwordReset.updateMany({ where: works(), data: { expiresAt: new Date() } });
    if (count === 0) throw new AppError(400, 'RESET_LINK_INVALID');
    await tx.passwordReset.updateMany({ where: { userId, expiresAt: { gt: new Date() } }, data: { expiresAt: new Date() } });
    await tx.user.update({ where: { id: userId }, data: { passwordHash, failedLoginCount: 0, lockedUntil: null } });
    await tx.session.deleteMany({ where: { userId } });
  });
  closeLines((owner) => owner.userId === userId);
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
