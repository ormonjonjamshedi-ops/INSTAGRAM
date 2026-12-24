// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import config from '../vite.config';

afterEach(() => vi.unstubAllEnvs());

it('[001-AC24] the site calls the server on the port from PORT', () => {
  vi.stubEnv('PORT', '4001');
  const settings = typeof config === 'function' ? config({ mode: 'development', command: 'serve' }) : config;
  expect(settings).toMatchObject({ server: { proxy: { '/api': 'http://localhost:4001' } } });
});
