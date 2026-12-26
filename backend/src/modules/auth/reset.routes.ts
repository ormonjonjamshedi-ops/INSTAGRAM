// /api/auth/reset: the forgotten password. A guest gets a code by email and then sets a new password.
import { Router } from 'express';
import { check } from '../../core/check.js';
import type { SendMail } from '../../core/mail.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { checkCodeRules, resetPasswordRules, sendCodeRules } from './auth.rules.js';
import { checkCode } from './email-code.service.js';
import { askForReset, resetKey, resetPassword } from './reset.service.js';

export function resetRoutes(db: PrismaClient, sendMail?: SendMail): Router {
  const router = Router();

  // The login page asks this first: without the mail there is no "Forgot password?".
  router.get('/', (_req, res) => {
    res.json({ enabled: sendMail !== undefined });
  });
  if (!sendMail) return router;

  router.post('/', async (req, res) => {
    const { email, language } = check(sendCodeRules, req.body);
    res.json({ waitSec: await askForReset(db, sendMail, email, language) });
  });

  router.post('/check', async (req, res) => {
    const { email, code } = check(checkCodeRules, req.body);
    await checkCode(db, resetKey(email), code);
    res.status(204).end();
  });

  router.post('/password', async (req, res) => {
    const { email, code, newPassword } = check(resetPasswordRules, req.body);
    await resetPassword(db, email, code, newPassword);
    res.status(204).end();
  });

  return router;
}
