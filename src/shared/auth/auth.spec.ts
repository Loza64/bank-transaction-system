import { type Request, type Response } from 'express';
import { AppError } from '../errors/AppError';
import { normalizeAmount } from '../utils/money.util';
import { assertCanGrant, type AuthUser } from './auth-user';
import { authorize } from './auth.middleware';
import { DEFAULT_ROLE_PERMISSIONS, PERMISSIONS } from './permissions';

const user = (permissions: string[]): AuthUser => ({
  id: 1,
  username: 'actor',
  sessionId: 'sid',
  role: null,
  permissions: new Set(permissions),
});

describe('authorize middleware', () => {
  const run = (auth: AuthUser | undefined) => {
    const next = jest.fn();
    const req = { auth } as Request;
    try {
      authorize(PERMISSIONS.ACCOUNTS_READ, PERMISSIONS.ACCOUNTS_READ_OWN)(req, {} as Response, next);
      return { next, error: undefined };
    } catch (error) {
      return { next, error: error as AppError };
    }
  };

  it('lets through a user with any of the permissions', () => {
    expect(run(user([PERMISSIONS.ACCOUNTS_READ_OWN])).next).toHaveBeenCalled();
  });

  it('rejects with 403 when the user lacks every permission', () => {
    expect(run(user([PERMISSIONS.USERS_READ])).error?.statusCode).toBe(403);
  });

  it('rejects with 401 when there is no authenticated user', () => {
    expect(run(undefined).error?.statusCode).toBe(401);
  });
});

describe('assertCanGrant (anti privilege escalation)', () => {
  const admin = user([...DEFAULT_ROLE_PERMISSIONS.ADMIN]);

  it('blocks granting permissions the actor does not have', () => {
    expect(() => assertCanGrant(admin, DEFAULT_ROLE_PERMISSIONS.SUPER_ADMIN)).toThrow(AppError);
  });

  it('allows granting a subset of the actor permissions', () => {
    expect(() => assertCanGrant(admin, [PERMISSIONS.USERS_READ])).not.toThrow();
  });

  it('ignores self-service (:own) permissions', () => {
    const compliance = user([...DEFAULT_ROLE_PERMISSIONS.COMPLIANCE_OFFICER]);
    expect(() => assertCanGrant(compliance, DEFAULT_ROLE_PERMISSIONS.CUSTOMER)).not.toThrow();
  });
});

describe('RBAC catalog', () => {
  it('keeps segregation of duties: ADMIN and AUDITOR cannot move money', () => {
    const moneyMovers = [
      PERMISSIONS.TRANSACTIONS_DEPOSIT,
      PERMISSIONS.TRANSACTIONS_WITHDRAW,
      PERMISSIONS.TRANSACTIONS_TRANSFER,
      PERMISSIONS.TRANSACTIONS_REVERSE,
    ];
    for (const role of ['ADMIN', 'AUDITOR'] as const) {
      expect(DEFAULT_ROLE_PERMISSIONS[role].some((p) => (moneyMovers as string[]).includes(p))).toBe(false);
    }
  });

  it('only gives customers self-service permissions', () => {
    expect(DEFAULT_ROLE_PERMISSIONS.CUSTOMER.every((p) => p.endsWith(':own'))).toBe(true);
  });
});

describe('normalizeAmount', () => {
  it.each([
    ['100', '100.00'],
    ['0100.5', '100.50'],
    ['0.01', '0.01'],
    ['999999999999999.99', '999999999999999.99'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeAmount(input)).toBe(expected);
  });
});
