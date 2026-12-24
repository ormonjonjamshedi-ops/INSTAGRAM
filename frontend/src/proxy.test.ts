// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import config from '../vite.config';

afterEach(() => vi.unstubAllEnvs());

it.each([
  ['4001', 'http://localhost:4001'],
  ['', 'http://localhost:3000'],
])('[001-AC24] the site calls the server on the port from PORT="%s"', (port, address) => {
  vi.stubEnv('PORT', port);
  const settings = typeof config === 'function' ? config({ mode: 'development', command: 'serve' }) : config;
  expect(settings).toMatchObject({ server: { proxy: { '/api': address } } });
});
