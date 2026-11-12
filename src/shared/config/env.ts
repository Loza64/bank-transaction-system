import { config } from 'dotenv';
import { buildDatabaseUrl } from './database-url';

config({ quiet: true });

export const env = {
  PORT: Number(process.env.PORT) || 4000,
  ORIGIN: process.env.ORIGIN,
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  isDev: (process.env.NODE_ENV ?? 'development') === 'development',

  DATABASE_URL: buildDatabaseUrl(),

  JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET ?? '',
  JWT_ACCESS_TTL_SECONDS: Number(process.env.JWT_ACCESS_TTL_SECONDS) || 900,
  JWT_ISSUER: process.env.JWT_ISSUER ?? 'bank-transaction-system',
  REFRESH_TOKEN_TTL_DAYS: Number(process.env.REFRESH_TOKEN_TTL_DAYS) || 7,

  REDIS_HOST: process.env.REDIS_HOST ?? 'localhost',
  REDIS_PORT: Number(process.env.REDIS_PORT) || 6379,
  REDIS_PASSWORD: process.env.REDIS_PASSWORD ?? '',
  IDEMPOTENCY_TTL_SECONDS: Number(process.env.IDEMPOTENCY_TTL_SECONDS) || 86_400,
};

export const assertRequiredEnv = (): void => {
  const problems: string[] = [];

  if (!env.DATABASE_URL) {
    problems.push('Configura POSTGRES_USER, POSTGRES_PASSWORD y POSTGRES_DB (o DATABASE_URL)');
  }
  if (env.JWT_ACCESS_SECRET.length < 32) {
    problems.push('JWT_ACCESS_SECRET es obligatoria y debe tener al menos 32 caracteres');
  }

  if (problems.length) {
    throw new Error(`Configuración inválida:\n - ${problems.join('\n - ')}`);
  }
};
