// @vitest-environment node
import { expect, it } from 'vitest';
import config from '../next.config';
import { serverAddress } from '../server-address';

it.each([
  ['PORT=4001', 'http://localhost:4001'],
  ['PORT=', 'http://localhost:3000'],
  ['', 'http://localhost:3000'],
])('[001-AC24] the site calls the server on the port from backend/.env: "%s"', (envFile, address) => {
  expect(serverAddress({}, envFile)).toBe(address);
});

it('[025-AC6] api requests go to the server from PORT or API_URL', async () => {
  expect(serverAddress({ API_URL: 'https://api.example/' }, 'PORT=4001')).toBe('https://api.example');
  expect(serverAddress({ VERCEL: '1' }, '')).toMatch(/^https:\/\/.+\.onrender\.com$/);
  // Next.js writes its own port here, it is not the port of our server.
  expect(serverAddress({ PORT: '5173' }, '')).toBe('http://localhost:3000');

  expect(await config.rewrites?.()).toEqual([
    { source: '/api/:path*', destination: expect.stringMatching(/^https?:\/\/[^/]+\/api\/:path\*$/) },
  ]);
});
