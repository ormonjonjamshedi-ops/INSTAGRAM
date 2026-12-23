import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { loadConfig, loadEnvFile } from './core/config.js';
import { redact } from './core/redact.js';

// Applies pending migrations before the server starts (ADR-0003). A failure stops the start.
try {
  loadEnvFile();
  const { databaseUrl } = loadConfig(process.env);
  const prisma = createRequire(import.meta.url).resolve('prisma/build/index.js');
  const result = spawnSync(process.execPath, [prisma, 'migrate', 'deploy'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, DATABASE_URL: databaseUrl },
    encoding: 'utf8',
    timeout: 120_000,
  });
  console.log(redact(`${result.stdout ?? ''}${result.stderr ?? ''}${result.error?.message ?? ''}`, databaseUrl).trim());
  if (result.status !== 0) {
    console.error('Database preparation failed; the server was not started.');
    process.exit(1);
  }
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
