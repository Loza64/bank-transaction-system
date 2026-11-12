import { once } from 'node:events';
import http from 'http';
import { createApp } from './app';
import { prisma } from './database/prisma.client';
import { connectRedis, redis } from './shared/cache/redis.client';
import { assertRequiredEnv, env } from './shared/config/env';
import { databaseLog, errorLog, serverLog, swaggerLog } from './shared/logger/logger';

const bootstrap = async (): Promise<void> => {
  assertRequiredEnv();

  await prisma.$queryRaw`SELECT 1`;
  databaseLog('Connected to PostgreSQL');

  await connectRedis();

  const app = createApp();
  const httpServer = http.createServer(app);

  const listening = once(httpServer, 'listening');
  httpServer.listen(env.PORT);
  await listening;

  serverLog(`Running on http://localhost:${env.PORT}`);
  swaggerLog(`Available on http://localhost:${env.PORT}/api-docs`);

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {return;}
    shuttingDown = true;
    serverLog('Received %s, shutting down gracefully...', signal);

    try {
      httpServer.close();
      await once(httpServer, 'close');
      serverLog('HTTP server closed');
      await prisma.$disconnect();
      databaseLog('Database connections closed');
      redis.destroy();
    } catch (err) {
      errorLog('Failed to close servers cleanly: %O', err);
      process.exitCode = 1;
    }
  };

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
};

bootstrap().catch(async (err: unknown) => {
  errorLog('Failed to start the server: %O', err);
  await prisma.$disconnect().catch(() => undefined);
  if (redis.isOpen) {
    redis.destroy();
  }
  process.exitCode = 1;
});
