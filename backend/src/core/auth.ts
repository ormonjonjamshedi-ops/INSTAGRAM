// Who is asking? The browser keeps a secret token in a cookie, the database keeps only its hash.
import { createHash, randomBytes } from 'node:crypto';
import type { CookieOptions, Request, RequestHandler, Response } from 'express';
import type { PrismaClient, Role } from '../generated/prisma/client.js';
import { AppError } from './errors.js';
import { mediaUrl } from './media-url.js';

const COOKIE_NAME = 'session';
const SESSION_LIFE = 7 * 24 * 60 * 60 * 1000; // 7 days

/** What a user may see about himself. Never add passwordHash here. */
export const meFields = {
  id: true, fullName: true, username: true, email: true, phone: true,
  bio: true, birthDate: true, phoneVisible: true, avatarId: true, role: true,
} as const;

type MeRow = {
  id: string; fullName: string; username: string; email: string; phone: string;
  bio: string; birthDate: Date | null; phoneVisible: boolean; avatarId: string | null; role: Role;
};
export type Me = ReturnType<typeof toMe>;

/** Turns the row of the database into what the site gets. The birthday looks like 2000-12-31. */
export function toMe({ avatarId, birthDate, role, ...rest }: MeRow) {
  return {
    ...rest,
    birthDate: birthDate?.toISOString().slice(0, 10) ?? null,
    avatarUrl: mediaUrl(avatarId),
    isAdmin: role === 'ADMIN',
  };
}

/** Creates a session and gives its token to the browser. */
export async function startSession(db: PrismaClient, res: Response, userId: string, appOrigin: string): Promise<void> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_LIFE);

  await db.session.deleteMany({ where: { userId, expiresAt: { lte: new Date() } } }); // old ones are not needed
  await db.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt } });
  res.cookie(COOKIE_NAME, token, { ...cookieOptions(appOrigin), maxAge: SESSION_LIFE });
}

/** Ends the session of this browser only. Returns its tokenHash. */
export async function endSession(db: PrismaClient, req: Request, res: Response, appOrigin: string): Promise<string | undefined> {
  const token = readToken(req);
  const tokenHash = token && hashToken(token);
  if (tokenHash) await db.session.deleteMany({ where: { tokenHash } });
  res.clearCookie(COOKIE_NAME, cookieOptions(appOrigin));
  return tokenHash;
}

/**
 * Put it before a route that needs a user. A guest and a banned person get 401.
 * After it: res.locals.user is the user, res.locals.tokenHash is the current session.
 */
export function requireUser(db: PrismaClient): RequestHandler {
  return async (req, res, next) => {
    const token = readToken(req);
    if (!token) throw new AppError(401, 'UNAUTHENTICATED');

    const session = await db.session.findUnique({
      where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() }, user: { bannedAt: null } },
      select: { tokenHash: true, user: { select: meFields } },
    });
    if (!session) throw new AppError(401, 'UNAUTHENTICATED');

    res.locals.user = toMe(session.user) satisfies Me;
    res.locals.tokenHash = session.tokenHash;
    next();
  };
}

/** Put it after requireUser. The right is given only in the database (R-075). For others the address does not exist. */
export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (!(res.locals.user as Me).isAdmin) throw new AppError(404, 'NOT_FOUND');
  next();
};

function cookieOptions(appOrigin: string): CookieOptions {
  return {
    httpOnly: true, // the code of the page cannot read it
    sameSite: 'lax', // other sites cannot send it with their forms
    secure: appOrigin.startsWith('https:'),
    path: '/',
  };
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** The header looks like this: "theme=dark; session=abc". */
function readToken(req: Request): string | undefined {
  const cookies = (req.get('Cookie') ?? '').split('; ');
  const ours = cookies.find((cookie) => cookie.startsWith(`${COOKIE_NAME}=`));
  return ours?.slice(COOKIE_NAME.length + 1);
}
