// Sends letters through Brevo. We use its HTTP address: the free Render does not let SMTP out.
import { z } from 'zod';

export type Mail = { to: string; subject: string; text: string };
export type Mailer = (mail: Mail) => Promise<void>;

const ADDRESS = 'https://api.brevo.com/v3/smtp/email';
const TIME_LIMIT = 15_000;

/** Without both settings there is no mail, and everything else works as before. */
export function createMailer(env: Record<string, string | undefined>): Mailer | undefined {
  const { BREVO_API_KEY: key, MAIL_FROM: from } = env;
  if (!key && !from) return undefined;
  if (!key || !z.email().safeParse(from).success) {
    console.error('The mail is off. Check the settings BREVO_API_KEY and MAIL_FROM.');
    return undefined;
  }

  return async ({ to, subject, text }) => {
    const response = await fetch(ADDRESS, {
      method: 'POST',
      headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ sender: { name: 'Lahza', email: from }, to: [{ email: to }], subject, textContent: text }),
      signal: AbortSignal.timeout(TIME_LIMIT),
    });
    if (response.ok) return;
    // The log shows only the name of an error, so the number goes there. The answer may contain the email.
    const error = new Error(`MAIL_REFUSED_${response.status}`);
    error.name = error.message;
    throw error;
  };
}
