// Runs before the server: creates or updates the tables in the database (ADR-0003).
// If something goes wrong, the server does not start.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { loadConfig, loadEnvFile } from './core/config.js';
import { redact } from './core/redact.js';

try {
  loadEnvFile();
  const { databaseUrl } = loadConfig(process.env);

  // The same as typing "prisma migrate deploy" in the backend folder.
  const backendFolder = fileURLToPath(new URL('..', import.meta.url));
  const prismaProgram = createRequire(import.meta.url).resolve('prisma/build/index.js');
  const result = spawnSync(process.execPath, [prismaProgram, 'migrate', 'deploy'], {
    cwd: backendFolder,
    env: { ...process.env, DATABASE_URL: databaseUrl },
    encoding: 'utf8',
    timeout: 120_000, // 2 minutes
  });

  // Show what Prisma said, but without the password.
  const output = [result.stdout, result.stderr, result.error?.message].filter(Boolean).join('\n');
  console.log(redact(output, databaseUrl).trim());

  if (result.status !== 0) {
    throw new Error('Database preparation failed; the server was not started.');
  }
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
