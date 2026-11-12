import { TokenService } from '../../../shared/auth/token.service';
import { env } from '../../../shared/config/env';
import { type UserService } from '../../user/application/user.service';
import { type UserRepository } from '../../user/domain/user.repository';
import { type SessionPrincipal, type SessionRecord, type SessionRepository } from '../domain/session.repository';
import { AuthService } from './auth.service';

jest.mock('../../../shared/utils/bcrypt.util', () => ({
  encryptPass: jest.fn(async (value: string) => `hash:${value}`),
  comparePass: jest.fn(async (value: string, hash: string) => hash === `hash:${value}`),
}));

const session = (overrides: Partial<SessionRecord> = {}): SessionRecord => ({
  id: 'session-1',
  userId: 1,
  expiresAt: new Date(Date.now() + 60_000),
  revokedAt: null,
  ...overrides,
});

const principal = (overrides: Partial<SessionPrincipal['user']> = {}): SessionPrincipal => ({
  session: session(),
  user: {
    id: 1,
    username: 'alice',
    blocked: false,
    deletedAt: null,
    role: { id: 7, name: 'CUSTOMER', active: true, deletedAt: null, permissions: [{ name: 'accounts:read:own' }] },
    ...overrides,
  },
});

const storedUser = {
  id: 1,
  username: 'alice',
  name: 'Alice',
  surname: 'Doe',
  email: 'alice@example.com',
  blocked: false,
  role: { id: 7, name: 'CUSTOMER' },
  createdAt: new Date(),
  updatedAt: new Date(),
  deletedAt: null,
  password: 'hash:Correct!Pass1',
};

describe('AuthService', () => {
  const tokenService = new TokenService();
  let sessions: jest.Mocked<SessionRepository>;
  let users: jest.Mocked<UserRepository>;
  let service: AuthService;

  beforeAll(() => {
    env.JWT_ACCESS_SECRET = 'test-secret-with-at-least-thirty-two-characters';
  });

  beforeEach(() => {
    sessions = {
      create: jest.fn(async (data) => session({ userId: data.userId })),
      findByTokenHash: jest.fn(),
      findPrincipal: jest.fn().mockResolvedValue(principal()),
      rotate: jest.fn(async (_id: string, _next) => session({ id: 'session-2' })),
      revoke: jest.fn(),
      revokeAllForUser: jest.fn(),
    };
    users = { findByIdentifier: jest.fn() } as unknown as jest.Mocked<UserRepository>;
    service = new AuthService(users, {} as UserService, sessions, tokenService);
  });

  it('logs in with valid credentials and never returns the password hash', async () => {
    users.findByIdentifier.mockResolvedValue(storedUser);

    const { user, tokens } = await service.login({ identifier: 'alice', password: 'Correct!Pass1' }, {});

    expect(tokens.tokenType).toBe('Bearer');
    expect(user).not.toHaveProperty('password');
    expect(sessions.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 1, tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/) }));
  });

  it('answers the same 401 for an unknown user and a wrong password', async () => {
    users.findByIdentifier.mockResolvedValueOnce(null).mockResolvedValueOnce(storedUser);

    await expect(service.login({ identifier: 'ghost', password: 'x' }, {})).rejects.toMatchObject({ statusCode: 401, message: 'Credenciales inválidas' });
    await expect(service.login({ identifier: 'alice', password: 'wrong' }, {})).rejects.toMatchObject({ statusCode: 401, message: 'Credenciales inválidas' });
  });

  it('refuses blocked users', async () => {
    users.findByIdentifier.mockResolvedValue({ ...storedUser, blocked: true });

    await expect(service.login({ identifier: 'alice', password: 'Correct!Pass1' }, {})).rejects.toMatchObject({ statusCode: 403 });
  });

  it('revokes every session when a rotated refresh token is reused', async () => {
    sessions.findByTokenHash.mockResolvedValue(session({ revokedAt: new Date() }));

    await expect(service.refresh('stolen-refresh-token-value', {})).rejects.toMatchObject({ statusCode: 401 });
    expect(sessions.revokeAllForUser).toHaveBeenCalledWith(1);
  });

  it('rotates a valid refresh token', async () => {
    sessions.findByTokenHash.mockResolvedValue(session());

    const tokens = await service.refresh('valid-refresh-token-value', {});

    expect(sessions.rotate).toHaveBeenCalledWith('session-1', expect.objectContaining({ userId: 1 }));
    expect(tokens.refreshToken).not.toBe('valid-refresh-token-value');
  });

  it('authenticates an access token and loads the role permissions', async () => {
    const { token } = tokenService.signAccessToken({ sub: 1, sid: 'session-1' });

    const user = await service.authenticate(token);

    expect(user.permissions.has('accounts:read:own')).toBe(true);
  });

  it('rejects access tokens of blocked users or inactive roles', async () => {
    const { token } = tokenService.signAccessToken({ sub: 1, sid: 'session-1' });

    sessions.findPrincipal.mockResolvedValueOnce(principal({ blocked: true }));
    await expect(service.authenticate(token)).rejects.toMatchObject({ statusCode: 401 });

    sessions.findPrincipal.mockResolvedValueOnce(
      principal({ role: { id: 7, name: 'CUSTOMER', active: false, deletedAt: null, permissions: [{ name: 'accounts:read:own' }] } }),
    );
    expect((await service.authenticate(token)).permissions.size).toBe(0);
  });
});
