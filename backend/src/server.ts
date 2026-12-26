// The program starts here: read the settings, then start the server.
import { createApp } from './app.js';
import { loadConfig, loadEnvFile } from './core/config.js';
import { brevoMail } from './core/mail.js';
import { prisma } from './core/prisma.js';
import { startDemo } from './demo/start-demo.js';
import { createCallRooms } from './modules/calls/call-rooms.js';
import { createCalls, startCalls } from './modules/calls/calls.service.js';
import { startOnceCleaner } from './modules/conversations/once.service.js';
import { startLive } from './modules/live/live.server.js';
import { createLives } from './modules/lives/lives.service.js';
import { startSweeper } from './modules/lives/lives.sweeper.js';
import { createVideoRooms } from './modules/lives/video-rooms.js';
import { startCleaner } from './modules/media/media.cleaner.js';

try {
  loadEnvFile();
  const config = loadConfig(process.env);
  const calls = config.liveKit && createCalls(prisma(), createCallRooms(config.liveKit, config.appOrigin));
  const lives = createLives(prisma(), config.appOrigin, config.liveKit && createVideoRooms(config.liveKit));
  const app = createApp(prisma(), config.appOrigin, config.mail && brevoMail(config.mail), calls, lives);

  const server = app.listen(config.port, (error) => {
    // Express also calls this function when the server could not start.
    if (error) {
      const portIsBusy = (error as NodeJS.ErrnoException).code === 'EADDRINUSE';
      console.error(
        portIsBusy
          ? `Port ${config.port} is already in use. Stop the other program or change PORT in backend/.env.`
          : error.message,
      );
      process.exit(1);
    }

    console.log(`API listening on port ${config.port}`);
    startCleaner(prisma());
    if (calls) startCalls(calls);
    startOnceCleaner(prisma());
    startSweeper(lives);
    if (config.demoPassword) void startDemo(prisma(), config.demoPassword); // the server works while the data is being added
  });
  startLive(server, prisma(), config.appOrigin);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
