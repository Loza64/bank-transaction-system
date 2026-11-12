/// <reference types="jest" />

import request from 'supertest';
import { createApp } from './app';
import { buildContainer } from './composition-root';
import { type Database } from './database/prisma.client';
import { type RedisClient } from './shared/cache/redis.client';

describe('app', () => {
  const queryRaw = jest.fn();
  const ping = jest.fn();
  const app = createApp(
    buildContainer({ $queryRaw: queryRaw } as unknown as Database, { ping } as unknown as RedisClient),
  );

  it('GET /api/health reports database and Redis status', async () => {
    queryRaw.mockResolvedValueOnce([1]);
    ping.mockResolvedValueOnce('PONG');
    expect((await request(app).get('/api/health')).body).toEqual({ status: 'ok', database: 'up', redis: 'up' });

    queryRaw.mockResolvedValueOnce([1]);
    ping.mockRejectedValueOnce(new Error('down'));
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'degraded', database: 'up', redis: 'down' });
  });

  it.each([
    ['get', '/api/users'],
    ['get', '/api/accounts'],
    ['post', '/api/transfers'],
    ['get', '/api/transactions'],
    ['get', '/api/roles'],
    ['get', '/api/auth/me'],
  ] as const)('%s %s requires a bearer token', async (method, path) => {
    const res = await request(app)[method](path);

    expect(res.status).toBe(401);
    expect(res.headers['www-authenticate']).toBe('Bearer');
  });

  it('rejects a malformed access token with 401', async () => {
    const res = await request(app).get('/api/accounts').set('Authorization', 'Bearer not-a-jwt');

    expect(res.status).toBe(401);
  });

  it('POST /api/auth/login validates the body before touching the database', async () => {
    const res = await request(app).post('/api/auth/login').send({ identifier: 'ab' });

    expect(res.status).toBe(400);
  });

  it('POST /api/auth/register rejects weak passwords and unknown fields', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'alice', name: 'Alice', surname: 'Doe', email: 'a@b.com', password: '12345678', roleId: 1 });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('password');
    expect(res.body.message).toContain('roleId');
  });
});
