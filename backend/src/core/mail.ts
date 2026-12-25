// Sends letters through Brevo. We use its HTTPS address: the free plan of Render closes the usual mail ports.

export type Mail = { to: string; subject: string; text: string };
export type SendMail = (mail: Mail) => Promise<void>;

const ADDRESS = 'https://api.brevo.com/v3/smtp/email';
const TIME_LIMIT = 10_000;

/** Returns a function that sends one letter. It throws when Brevo did not take the letter. */
export function brevoMail({ apiKey, from }: { apiKey: string; from: string }): SendMail {
  return async ({ to, subject, text }) => {
    const response = await fetch(ADDRESS, {
      method: 'POST',
      headers: { 'api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender: { name: 'Lahza', email: from },
        to: [{ email: to }],
        subject,
        textContent: text,
        htmlContent: `<p>${text.replaceAll('\n', '<br>')}</p>`, // our own text only, nothing a visitor typed
      }),
      signal: AbortSignal.timeout(TIME_LIMIT),
    });
    // Only the number goes to the logs: the answer of Brevo may repeat the address of the person.
    if (!response.ok) {
      console.error('Brevo refused the letter:', response.status);
      throw new Error('MAIL_REFUSED');
    }
  };
}
