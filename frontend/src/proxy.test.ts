// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import config from '../next.config';
import { serverAddress } from '../server-address';

// The real settings of the site read this text instead of the file of this computer.
vi.mock('node:fs', () => {
  const isEnvFile = (path: string) => path.replaceAll('\\', '/').endsWith('/../backend/.env');
  return { existsSync: isEnvFile, readFileSync: () => 'PORT=4001' };
});

afterEach(() => vi.unstubAllEnvs());

async function apiAddress() {
  const [rule] = (await config.rewrites?.()) as { source: string; destination: string }[];
  expect(rule?.source).toBe('/api/:path*');
  return rule?.destination;
}

it('[001-AC24] [025-AC6] the site sends api requests to the port from backend/.env', async () => {
  vi.stubEnv('API_URL', '');
  vi.stubEnv('VERCEL', '');
  vi.stubEnv('PORT', '5173'); // Next.js writes its own port here, it is not the port of our server
  expect(await apiAddress()).toBe('http://localhost:4001/api/:path*');
});

it('[013-AC22] the browser knows the address of the server for the live connection', () => {
  expect(config.env?.SERVER_ADDRESS).toMatch(/^https?:\/\/[^/]+$/);
});

it('[025-AC6] API_URL is stronger than PORT', async () => {
  vi.stubEnv('API_URL', 'https://api.example/');
  expect(await apiAddress()).toBe('https://api.example/api/:path*');
});

it.each(['PORT=', ''])('[001-AC24] without PORT the server is on 3000: "%s"', (envFile) => {
  expect(serverAddress({}, envFile)).toBe('http://localhost:3000');
});

it('[025-AC6] on Vercel the server is on Render', () => {
  expect(serverAddress({ VERCEL: '1' }, '')).toMatch(/^https:\/\/.+\.onrender\.com$/);
});

it('[004-AC12] Next.js lets a video of 15 MB through, not only 10 MB', () => {
  expect(config.experimental?.proxyClientMaxBodySize).toBe('16mb');
});
