import { type RedisClient } from '../../../../shared/cache/redis.client';
import { env } from '../../../../shared/config/env';
import { errorLog } from '../../../../shared/logger/logger';
import { type IdempotencyRecord, type IdempotencyStore } from '../../domain/idempotency.store';

const PROCESSING_TTL_SECONDS = 60;

const redisKey = (userId: number, key: string): string => `idempotency:transactions:${userId}:${key}`;

const parse = (raw: string): IdempotencyRecord | null => {
  try {
    const value = JSON.parse(raw) as Partial<IdempotencyRecord>;
    if (value.status === 'processing' && typeof value.fingerprint === 'string') {
      return { status: 'processing', fingerprint: value.fingerprint };
    }
    if (value.status === 'completed' && typeof value.fingerprint === 'string' && typeof value.transactionId === 'number') {
      return { status: 'completed', fingerprint: value.fingerprint, transactionId: value.transactionId };
    }
    return null;
  } catch {
    return null;
  }
};

export class RedisIdempotencyStore implements IdempotencyStore {
  constructor(private readonly redis: RedisClient) {}

  async acquire(userId: number, key: string, fingerprint: string): Promise<IdempotencyRecord | null> {
    const record: IdempotencyRecord = { status: 'processing', fingerprint };

    try {
      const result = await this.redis.set(redisKey(userId, key), JSON.stringify(record), {
        condition: 'NX',
        expiration: { type: 'EX', value: PROCESSING_TTL_SECONDS },
      });
      if (result === 'OK') {
        return null;
      }

      const existing = await this.redis.get(redisKey(userId, key));
      return existing ? parse(existing) : null;
    } catch (err) {
      errorLog('Idempotency store unavailable, falling back to the database constraint: %O', err);
      return null;
    }
  }

  async complete(userId: number, key: string, fingerprint: string, transactionId: number): Promise<void> {
    const record: IdempotencyRecord = { status: 'completed', fingerprint, transactionId };

    try {
      await this.redis.set(redisKey(userId, key), JSON.stringify(record), {
        expiration: { type: 'EX', value: env.IDEMPOTENCY_TTL_SECONDS },
      });
    } catch (err) {
      errorLog('Could not persist idempotency result in Redis: %O', err);
    }
  }

  async release(userId: number, key: string): Promise<void> {
    try {
      await this.redis.del(redisKey(userId, key));
    } catch (err) {
      errorLog('Could not release idempotency key in Redis: %O', err);
    }
  }
}
