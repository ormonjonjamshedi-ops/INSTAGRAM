import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';
import { loadEnvFile } from '../../src/core/config.js';
import { assertTestDatabase } from './test-database.js';

/** Empties the test database and applies the migrations, once before all tests. */
export default async function setup(): Promise<void> {
  loadEnvFile();
  const url = assertTestDatabase(process.env);
  const client = new Client({ connectionString: url });
  await client.connect();
  await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  await client.end();

  const root = fileURLToPath(new URL('../..', import.meta.url));
  if (!existsSync(`${root}/prisma/migrations`)) return;
  const prisma = createRequire(import.meta.url).resolve('prisma/build/index.js');
  execFileSync(process.execPath, [prisma, 'migrate', 'deploy'], {
    cwd: root,
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
}
