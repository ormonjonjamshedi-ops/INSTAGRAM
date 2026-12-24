import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { createServer, type AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

it('[001-AC24] a busy port stops the server with a clear message', async () => {
  // Take any free port, then ask the server to use the same one.
  const other = createServer().listen(0);
  await once(other, 'listening');
  const { port } = other.address() as AddressInfo;

  const tsx = createRequire(import.meta.url).resolve('tsx/cli');
  const server = spawn(process.execPath, [tsx, 'src/server.ts'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, PORT: String(port) },
    timeout: 20000,
  });
  let output = '';
  server.stdout.on('data', (text) => (output += text));
  server.stderr.on('data', (text) => (output += text));

  try {
    const [exitCode] = await once(server, 'close');
    expect(output.trim()).toBe(`Port ${port} is already in use. Stop the other program or change PORT in backend/.env.`);
    expect(exitCode).toBe(1);
  } finally {
    server.kill();
    other.close();
  }
});
