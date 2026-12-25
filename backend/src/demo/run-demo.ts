// The command "npm run demo": fills the database with demo people and posts.
import { loadConfig, loadEnvFile } from '../core/config.js';
import { prisma } from '../core/prisma.js';
import { startDemo } from './start-demo.js';

try {
  loadEnvFile();
  const isReady = await startDemo(prisma(), loadConfig(process.env).demoPassword);
  await prisma().$disconnect();
  process.exitCode = isReady ? 0 : 1;
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
