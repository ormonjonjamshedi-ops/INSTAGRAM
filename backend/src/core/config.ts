// Settings of the server. They come from the file backend/.env.
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

export type Config = {
  databaseUrl: string;
  port: number;
  appOrigin: string; // the address of the site, for example http://localhost:5173
  mail?: { apiKey: string; from: string }; // Brevo; without it the registration asks for no email code
  demoPassword?: string; // the password of the demo people; without it there are no demo people
};

const emptyIsNothing = (value: unknown) => (typeof value === 'string' && value.trim() === '' ? undefined : value);

// The rules every setting must follow.
const settingsRules = z.object({
  DATABASE_URL: z.string().min(1),
  // An empty line "PORT=" means the same as no line.
  PORT: z.preprocess((value) => (value === '' ? undefined : value), z.coerce.number().int().positive().default(3000)),
  // Without http:// the address is read wrongly, and every form of the site gets 403.
  APP_ORIGIN: z.url({ protocol: /^https?$/ }).default('http://localhost:5173'),
  // Both or none of these two: see below.
  BREVO_API_KEY: z.preprocess(emptyIsNothing, z.string().trim().optional()),
  MAIL_FROM: z.preprocess(emptyIsNothing, z.string().trim().pipe(z.email()).optional()),
  // Its length is checked in demo/fill-demo.ts: a bad value must not stop the server.
  DEMO_PASSWORD: z.string().optional(),
});

/** Copies the settings from backend/.env into process.env. */
export function loadEnvFile(): void {
  const path = fileURLToPath(new URL('../../.env', import.meta.url));
  try {
    process.loadEnvFile(path);
  } catch (error) {
    // ENOENT means "no such file". That is fine: on Render the settings come from the site itself.
    const fileIsMissing = (error as NodeJS.ErrnoException).code === 'ENOENT';
    if (!fileIsMissing) throw error;
  }
}

/** Checks the settings and returns them. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const result = settingsRules.safeParse(env);

  if (result.success) {
    const { DATABASE_URL, PORT, APP_ORIGIN, BREVO_API_KEY, MAIL_FROM, DEMO_PASSWORD } = result.data;
    // One of the two alone is a mistake. Say it now, or the codes would stay off and nobody would notice.
    if (BREVO_API_KEY && !MAIL_FROM) throw new Error('Missing required setting: MAIL_FROM');
    if (MAIL_FROM && !BREVO_API_KEY) throw new Error('Missing required setting: BREVO_API_KEY');
    const mail = BREVO_API_KEY && MAIL_FROM ? { apiKey: BREVO_API_KEY, from: MAIL_FROM } : undefined;
    return { databaseUrl: DATABASE_URL, port: PORT, appOrigin: new URL(APP_ORIGIN).origin, mail, demoPassword: DEMO_PASSWORD || undefined };
  }

  // Show only the name of the setting. Its value may be a password.
  const name = String(result.error.issues[0]?.path[0]);
  const problem = env[name] ? 'Invalid' : 'Missing required';
  throw new Error(`${problem} setting: ${name}`);
}
