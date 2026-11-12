import { Router } from 'express';
import { type Database } from '../../../../database/prisma.client';
import { type RedisClient } from '../../../../shared/cache/redis.client';

/**
 * @swagger
 * tags:
 *   - name: Health
 *     description: Estado del servicio
 *
 * /api/health:
 *   get:
 *     summary: Comprueba que la API, la base de datos y Redis responden
 *     tags: [Health]
 *     responses:
 *       200: { description: Todo operativo }
 *       503: { description: La base de datos o Redis no responden }
 */
export const buildHealthRouter = (prisma: Database, redis: RedisClient): Router => {
  const router = Router();

  const check = async (probe: () => Promise<unknown>): Promise<'up' | 'down'> => {
    try {
      await probe();
      return 'up';
    } catch {
      return 'down';
    }
  };

  router.get('/', async (_req, res) => {
    const [database, cache] = await Promise.all([
      check(() => prisma.$queryRaw`SELECT 1`),
      check(() => redis.ping()),
    ]);
    const healthy = database === 'up' && cache === 'up';
    res.status(healthy ? 200 : 503).json({ status: healthy ? 'ok' : 'degraded', database, redis: cache });
  });

  return router;
};
