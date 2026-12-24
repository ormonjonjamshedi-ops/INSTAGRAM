// Where our server (backend/) lives.
import { parseEnv } from 'node:util';

const PUBLIC_SERVER = 'https://lahza-api-ntaj.onrender.com'; // Render, used by the site on Vercel

/**
 * API_URL wins if it is set. On Vercel it is the public server, on a computer the local one.
 * `envFile` is the text of backend/.env. We take only PORT from it, no secrets.
 * Do not read env.PORT here: Next.js writes its own port into it.
 */
export function serverAddress(env: Record<string, string | undefined>, envFile: string): string {
  if (env.API_URL) return env.API_URL.replace(/\/$/, '');
  if (env.VERCEL) return PUBLIC_SERVER;
  return `http://localhost:${parseEnv(envFile).PORT || '3000'}`;
}
