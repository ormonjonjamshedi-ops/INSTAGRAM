// /api/auth/reset: the forgotten password. A guest asks for a link and then sets a new password.
import { Router } from 'express';
import { z } from 'zod';
import { check } from '../../core/check.js';
import { AppError } from '../../core/errors.js';
import type { SendMail } from '../../core/mail.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { emailRule, newPassword } from './auth.rules.js';
import { mailLanguages, resetMail, type MailLanguage } from './reset.mail.js';
import { createResetToken, resetPassword } from './reset.service.js';

const askRules = z.strictObject({ email: emailRule, language: z.enum(mailLanguages) });
const changeRules = z.strictObject({ token: z.string(), newPassword });

export function resetRoutes(db: PrismaClient, appOrigin: string, sendMail?: SendMail): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({ enabled: Boolean(sendMail) });
  });

  router.post('/', (req, res) => {
    if (!sendMail) throw new AppError(404, 'NOT_FOUND');
    const { email, language } = check(askRules, req.body);
    // The answer is the same for every email and does not wait, so nobody learns who has an account.
    res.status(204).end();
    sendLink(sendMail, email, language).catch((error: Error) => console.error('The reset mail was not sent:', error.name));
  });

  router.post('/password', async (req, res) => {
    const { token, newPassword: password } = check(changeRules, req.body);
    await resetPassword(db, token, password);
    res.status(204).end();
  });

  async function sendLink(send: SendMail, email: string, language: MailLanguage) {
    const token = await createResetToken(db, email);
    // After "#": the browser never sends this part to a server, so it does not get into any log.
    if (token) await send(resetMail(email, `${appOrigin}/reset-password#${token}`, language));
  }

  return router;
}
