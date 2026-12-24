// The program starts here: read the settings, then start the server.
import { createApp } from './app.js';
import { loadConfig, loadEnvFile } from './core/config.js';

try {
  loadEnvFile();
  const config = loadConfig(process.env);
  const app = createApp();

  app.listen(config.port, () => {
    console.log(`API listening on port ${config.port}`);
  });
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
