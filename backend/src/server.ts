import { createApp } from './app.js';
import { loadConfig, loadEnvFile } from './core/config.js';

try {
  loadEnvFile();
  const { port } = loadConfig(process.env);
  createApp().listen(port, () => console.log(`API listening on port ${port}`));
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
