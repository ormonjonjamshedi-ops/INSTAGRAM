// Registration, login, logout and the change of the password.
import { Router } from 'express';
import { endSession, meFields, requireUser, startSession, type Me } from '../../core/auth.js';
import { AppError } from '../../core/errors.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { changePasswordRules, check, cleanEmail, loginRules, registerRules } from './auth.rules.js';
import { hashPassword, isPasswordRight, pretendToCheck } from './password.js';

const MAX_TRIES = 5;
const LOCK_TIME = 15 * 60 * 1000; // 15 minutes

export function authRoutes(db: PrismaClient, appOrigin: string): Router {
  const router = Router();

  router.post('/register', async (req, res) => {
    const { password, ...person } = check(registerRules, req.body);
    await refuseTaken(db, person);
    const passwordHash = await hashPassword(password);

    let user: Me;
    try {
      user = await db.user.create({ data: { ...person, passwordHash }, select: meFields });
    } catch (error) {
      // Someone could take the same name a moment ago. Then this check stops the request.
      await refuseTaken(db, person);
      throw error;
    }

    await startSession(db, res, user.id, appOrigin);
    res.status(201).json({ user });
  });

  router.post('/login', async (req, res) => {
    const { email: typedEmail, password } = check(loginRules, req.body);
    const email = cleanEmail(typedEmail);
    const user = email ? await db.user.findUnique({ where: { email }, select: { ...meFields, passwordHash: true } }) : null;

    if (!user) {
      await pretendToCheck(password);
      throw new AppError(401, 'INVALID_CREDENTIALS');
    }

    const isLastTry = await useOneTry(db, user.id);
    const { passwordHash, ...me } = user;
    if (!(await isPasswordRight(password, passwordHash))) {
      throw isLastTry ? new AppError(423, 'ACCOUNT_LOCKED') : new AppError(401, 'INVALID_CREDENTIALS');
    }

    await db.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null } });
    await startSession(db, res, user.id, appOrigin);
    res.json({ user: me satisfies Me });
  });

  router.post('/logout', async (req, res) => {
    await endSession(db, req, res, appOrigin);
    res.status(204).end();
  });

  router.post('/password', requireUser(db), async (req, res) => {
    const { currentPassword, newPassword } = check(changePasswordRules, req.body);
    const { id } = res.locals.user as Me;

    const { passwordHash } = await db.user.findUniqueOrThrow({ where: { id }, select: { passwordHash: true } });
    if (!(await isPasswordRight(currentPassword, passwordHash))) {
      throw new AppError(400, 'VALIDATION_ERROR', { currentPassword: 'WRONG_PASSWORD' });
    }

    const newHash = await hashPassword(newPassword);
    const currentSession = res.locals.tokenHash as string;
    await db.$transaction([
      db.user.update({ where: { id }, data: { passwordHash: newHash } }),
      db.session.deleteMany({ where: { userId: id, tokenHash: { not: currentSession } } }),
    ]);
    res.status(204).end();
  });

  return router;
}

/** GET /api/me: who am I? */
export function meRoutes(db: PrismaClient): Router {
  const router = Router();
  router.get('/', requireUser(db), (_req, res) => {
    res.set('Cache-Control', 'no-store').json({ user: res.locals.user as Me });
  });
  return router;
}

/** Stops the request when the username, the email or the phone belongs to someone else. */
async function refuseTaken(db: PrismaClient, person: { username: string; email: string; phone: string }): Promise<void> {
  const { username, email, phone } = person;
  const others = await db.user.findMany({
    where: { OR: [{ username }, { email }, { phone }] },
    select: { username: true, email: true, phone: true },
  });
  if (others.length === 0) return;

  const fields: Record<string, string> = {};
  for (const other of others) {
    if (other.username === username) fields.username = 'USERNAME_TAKEN';
    if (other.email === email) fields.email = 'EMAIL_TAKEN';
    if (other.phone === phone) fields.phone = 'PHONE_TAKEN';
  }
  throw new AppError(409, 'CONFLICT', fields);
}

/**
 * Takes one of the five tries BEFORE the password is checked, so many requests at once cannot get more.
 * The fifth try locks the account at once; a right password opens it again.
 * Returns true when this was the last try.
 */
async function useOneTry(db: PrismaClient, id: string): Promise<boolean> {
  const now = new Date();
  await db.user.updateMany({ where: { id, lockedUntil: { lte: now } }, data: { failedLoginCount: 0, lockedUntil: null } });

  return db.$transaction(async (tx) => {
    const [user] = await tx.user.updateManyAndReturn({
      where: { id, lockedUntil: null, failedLoginCount: { lt: MAX_TRIES } },
      data: { failedLoginCount: { increment: 1 } },
      select: { failedLoginCount: true },
    });
    if (!user) throw new AppError(423, 'ACCOUNT_LOCKED');

    const isLastTry = user.failedLoginCount === MAX_TRIES;
    if (isLastTry) {
      await tx.user.update({ where: { id }, data: { lockedUntil: new Date(now.getTime() + LOCK_TIME) } });
    }
    return isLastTry;
  });
}
