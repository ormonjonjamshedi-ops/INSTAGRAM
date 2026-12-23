import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createPrisma } from '../src/core/prisma.js';

describe('health', () => {
  it('[001-AC27] health reports server and database', async () => {
    const res = await request(createApp()).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', database: 'ok' });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('[001-AC27] exposes no other data route', async () => {
    for (const path of ['/api/users', '/api/posts', '/api/me']) {
      const res = await request(createApp()).get(path);
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: { code: 'NOT_FOUND' } });
    }
  });

  it('[001-AC28] database down gives 503 without connection details', async () => {
    const down = createPrisma('postgresql://secretuser:secretpw@127.0.0.1:1/secretdb');
    const res = await request(createApp(down)).get('/api/health');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ error: { code: 'DATABASE_UNAVAILABLE' } });
  });

  it('[001-AC29] the server does not start without a required setting', () => {
    const tsx = createRequire(import.meta.url).resolve('tsx/cli');
    const result = spawnSync(process.execPath, [tsx, 'src/server.ts'], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      env: { ...process.env, DATABASE_URL: '' },
      encoding: 'utf8',
      timeout: 30000,
    });
    expect(result.status).toBe(1);
    expect((result.stdout + result.stderr).trim()).toBe('Missing required setting: DATABASE_URL');
  });
});
