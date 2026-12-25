// Settings of the server. They come from the file backend/.env.
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

export type Config = {
  databaseUrl: string;
  port: number;
  appOrigin: string; // the address of the site, for example http://localhost:5173
  demoPassword?: string; // the password of the demo people; without it there are no demo people
};

// The rules every setting must follow.
const settingsRules = z.object({
  DATABASE_URL: z.string().min(1),
  // An empty line "PORT=" means the same as no line.
  PORT: z.preprocess((value) => (value === '' ? undefined : value), z.coerce.number().int().positive().default(3000)),
  // Without http:// the address is read wrongly, and every form of the site gets 403.
  APP_ORIGIN: z.url({ protocol: /^https?$/ }).default('http://localhost:5173'),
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
    const { DATABASE_URL, PORT, APP_ORIGIN, DEMO_PASSWORD } = result.data;
    return { databaseUrl: DATABASE_URL, port: PORT, appOrigin: new URL(APP_ORIGIN).origin, demoPassword: DEMO_PASSWORD || undefined };
  }

  // Show only the name of the setting. Its value may be a password.
  const name = String(result.error.issues[0]?.path[0]);
  const problem = env[name] ? 'Invalid' : 'Missing required';
  throw new Error(`${problem} setting: ${name}`);
}
