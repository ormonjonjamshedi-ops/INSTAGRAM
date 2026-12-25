// The forgotten password: a code goes to the email, and the right code changes the password.
import { AppError } from '../../core/errors.js';
import type { SendMail } from '../../core/mail.js';
import { hashPassword } from '../../core/password.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { closeLines } from '../live/live.hub.js';
import { checkCode, keepCode, makeCode, spendCode, type Language, type Letters } from './email-code.service.js';

const DEMO_EMAIL = '@lahza.example'; // the demo people have no mailbox

const letters: Letters = {
  tg: (code) => ({ subject: `${code} — рамзи Lahza`, text: `Рамзи шумо барои пароли нав дар Lahza: ${code}\nРамз 10 дақиқа кор мекунад. Агар инро шумо напурсида бошед, рамзро ба касе надиҳед: паролатон иваз намешавад.` }),
  ru: (code) => ({ subject: `${code} — код Lahza`, text: `Ваш код для нового пароля в Lahza: ${code}\nКод действует 10 минут. Если вы его не запрашивали, никому его не сообщайте: ваш пароль не изменится.` }),
  en: (code) => ({ subject: `${code} is your Lahza code`, text: `Your code for a new password in Lahza: ${code}\nIt works for 10 minutes. If you did not ask for it, do not give it to anyone: your password will not change.` }),
};

/** The codes of the registration and of the password live in one table. This keeps them apart: no email has ":". */
export const resetKey = (email: string) => `reset:${email}`;

/**
 * Returns the seconds to wait before the next code. The letter goes out later. An unknown email also gets
 * a row, with a code that nobody knows, so all the answers are the same and nobody learns who has an account.
 */
export async function askForReset(db: PrismaClient, sendMail: SendMail, email: string, language: Language): Promise<number> {
  const { code, codeHash } = await makeCode();
  const key = resetKey(email);
  const waitSec = await keepCode(db, key, codeHash);

  void sendLetter().catch(async (error: Error) => {
    console.error('The reset code was not sent:', error.name);
    await db.emailCode.deleteMany({ where: { email: key, codeHash } }).catch(() => {}); // the person may try again at once
  });
  return waitSec;

  async function sendLetter() {
    if (email.endsWith(DEMO_EMAIL)) return;
    const user = await db.user.findUnique({ where: { email, bannedAt: null }, select: { id: true } });
    if (user) await sendMail({ to: email, ...letters[language](code) });
  }
}

/** Sets the new password, ends all sessions and opens a locked account. The code does not work a second time. */
export async function resetPassword(db: PrismaClient, email: string, code: string, newPassword: string): Promise<void> {
  const codeHash = await checkCode(db, resetKey(email), code);
  const passwordHash = await hashPassword(newPassword);

  const userId = await db.$transaction(async (tx) => {
    await spendCode(tx, resetKey(email), codeHash);
    const [user] = await tx.user.updateManyAndReturn({
      where: { email, bannedAt: null },
      data: { passwordHash, failedLoginCount: 0, lockedUntil: null },
      select: { id: true },
    });
    if (!user) throw new AppError(400, 'CODE_EXPIRED');
    await tx.session.deleteMany({ where: { userId: user.id } });
    return user.id;
  });
  closeLines((owner) => owner.userId === userId);
}
