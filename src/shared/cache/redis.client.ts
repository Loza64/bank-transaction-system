import { createClient } from 'redis';
import { env } from '../config/env';
import { errorLog, redisLog } from '../logger/logger';

export type RedisClient = ReturnType<typeof createRedisClient>;

const CONNECT_TIMEOUT_MS = 5_000;

export const createRedisClient = () => {
  const client = createClient({
    socket: {
      host: env.REDIS_HOST,
      port: env.REDIS_PORT,
      connectTimeout: CONNECT_TIMEOUT_MS,
      reconnectStrategy: (retries: number) => Math.min(retries * 200, 5_000),
    },
    password: env.REDIS_PASSWORD || undefined,
    disableOfflineQueue: true,
  });

  client.on('error', (err: unknown) => errorLog('Redis error: %O', err));
  client.on('ready', () => redisLog('Connected to Redis'));
  client.on('reconnecting', () => redisLog('Reconnecting to Redis...'));

  return client;
};

export const redis = createRedisClient();

export const connectRedis = async (client: RedisClient = redis): Promise<void> => {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`No se pudo conectar a Redis en ${env.REDIS_HOST}:${env.REDIS_PORT}`)),
      CONNECT_TIMEOUT_MS,
    );
  });

  try {
    await Promise.race([client.connect(), timeout]);
  } finally {
    clearTimeout(timer);
  }
};
