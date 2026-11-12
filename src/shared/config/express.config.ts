import { env } from './env';

const origin = env.ORIGIN ? env.ORIGIN.trim().split(',') : '*';

export const corsConfig = {
  origin,
  credentials: !!env.ORIGIN,
  allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
  exposedHeaders: ['Location', 'Idempotent-Replayed'],
};

export const jsonConfig = {
  limit: '100kb',
  type: 'application/json',
};

export const urlEncodeConfig = {
  extended: false,
  limit: '100kb',
  parameterLimit: 100,
};
