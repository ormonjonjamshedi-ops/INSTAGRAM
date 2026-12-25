// The code that proves an email: make it, send it, check it. For the registration and for the forgotten password.
import { randomInt } from 'node:crypto';
import { AppError } from '../../core/errors.js';
import type { SendMail } from '../../core/mail.js';
import { hashPassword, isPasswordRight } from '../../core/password.js';
import type { EmailCode, Prisma, PrismaClient } from '../../generated/prisma/client.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const LIFE = 10 * MINUTE;
const LIFE_AFTER_CHECK = 30 * MINUTE;
const PAUSE = MINUTE; // between two letters to one email
const MAX_IN_HOUR = 5;
const MAX_TRIES = 5;

export type Language = 'tg' | 'ru' | 'en';
export type Letters = Record<Language, (code: string) => { subject: string; text: string }>;

const letters: Letters = {
  tg: (code) => ({ subject: `${code} — рамзи Lahza`, text: `Рамзи шумо барои бақайдгирӣ дар Lahza: ${code}\nРамз 10 дақиқа кор мекунад. Агар инро шумо напурсида бошед, ба мактуб аҳамият надиҳед.` }),
  ru: (code) => ({ subject: `${code} — код Lahza`, text: `Ваш код для регистрации в Lahza: ${code}\nКод действует 10 минут. Если вы его не запрашивали, просто не обращайте внимания на письмо.` }),
  en: (code) => ({ subject: `${code} is your Lahza code`, text: `Your code to sign up for Lahza: ${code}\nIt works for 10 minutes. If you did not ask for it, ignore this letter.` }),
};

export async function makeCode(): Promise<{ code: string; codeHash: string }> {
  const code = String(randomInt(1_000_000)).padStart(6, '0');
  return { code, codeHash: await hashPassword(code) }; // slow on purpose: a million codes are quick to try with a simple hash
}

/** Sends a new code; the old one stops working. Returns how many seconds to wait before the next one. */
export async function sendCode(db: PrismaClient, sendMail: SendMail, email: string, language: Language): Promise<number> {
  const { code, codeHash } = await makeCode();
  const waitSec = await keepCode(db, email, codeHash);

  try {
    await sendMail({ to: email, ...letters[language](code) });
  } catch (error) {
    console.error('The code was not sent:', (error as Error).name);
    await db.emailCode.deleteMany({ where: { email, codeHash } }); // the person may try again at once
    throw new AppError(502, 'MAIL_FAILED');
  }
  return waitSec;
}

/**
 * Writes the code, or stops the request when the last letter was a moment ago. Safe for many requests at once.
 * Returns how many seconds to wait before the next one.
 */
export async function keepCode(db: PrismaClient, email: string, codeHash: string): Promise<number> {
  const now = new Date();
  const hourAgo = new Date(now.getTime() - HOUR);
  const fresh = { codeHash, sentAt: now, expiresAt: new Date(now.getTime() + LIFE), tries: 0 };
  const isPaused = { sentAt: { lte: new Date(now.getTime() - PAUSE) } };

  // Rows of people who never finished.
  await db.emailCode.deleteMany({ where: { hourStart: { lte: hourAgo }, expiresAt: { lte: now } } });

  const added = await db.emailCode.createMany({ data: { email, ...fresh, hourStart: now }, skipDuplicates: true });
  if (added.count === 1) return PAUSE / 1000;
  const sameHour = await db.emailCode.updateMany({
    where: { email, ...isPaused, hourStart: { gt: hourAgo }, sentInHour: { lt: MAX_IN_HOUR } },
    data: { ...fresh, sentInHour: { increment: 1 } },
  });
  if (sameHour.count === 1) return waitNow();
  const newHour = await db.emailCode.updateMany({
    where: { email, ...isPaused, hourStart: { lte: hourAgo } },
    data: { ...fresh, hourStart: now, sentInHour: 1 },
  });
  if (newHour.count === 1) return PAUSE / 1000;
  throw new AppError(429, 'TOO_SOON', { waitSec: String(await waitNow()) });

  async function waitNow(): Promise<number> {
    const row = await db.emailCode.findUnique({ where: { email } });
    return row ? secondsToWait(row) : 1;
  }
}

function secondsToWait({ sentAt, hourStart, sentInHour }: EmailCode): number {
  const afterPause = sentAt.getTime() + PAUSE;
  const next = sentInHour < MAX_IN_HOUR ? afterPause : Math.max(afterPause, hourStart.getTime() + HOUR);
  return Math.max(1, Math.ceil((next - Date.now()) / 1000));
}

/**
 * Stops the request when the code is wrong or no longer works. Returns the hash of the right code.
 * Like the login, it takes a try BEFORE the check, so many requests at once cannot get more than five.
 */
export async function checkCode(db: PrismaClient, email: string, code: string): Promise<string> {
  const [row] = await db.emailCode.updateManyAndReturn({
    where: { email, expiresAt: { gt: new Date() }, tries: { lt: MAX_TRIES } },
    data: { tries: { increment: 1 } },
  });
  if (!row) throw new AppError(400, 'CODE_EXPIRED');

  if (!(await isPasswordRight(code, row.codeHash))) {
    throw new AppError(400, row.tries === MAX_TRIES ? 'CODE_EXPIRED' : 'WRONG_CODE');
  }

  // The first right answer gives time for the last step. Later ones must not make it longer.
  const isFirst = row.expiresAt.getTime() <= row.sentAt.getTime() + LIFE;
  await db.emailCode.updateMany({
    where: { email, codeHash: row.codeHash },
    data: { tries: 0, expiresAt: isFirst ? new Date(Date.now() + LIFE_AFTER_CHECK) : undefined },
  });
  return row.codeHash;
}

/** One code makes one account. Runs in the transaction that creates the account. */
export async function spendCode(tx: Prisma.TransactionClient, email: string, codeHash: string): Promise<void> {
  const { count } = await tx.emailCode.deleteMany({ where: { email, codeHash } });
  if (count === 0) throw new AppError(400, 'CODE_EXPIRED');
}
