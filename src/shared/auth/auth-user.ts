import { type Request } from 'express';
import { AppError } from '../errors/AppError';
import { type Permission } from './permissions';

export interface AuthUser {
  id: number;
  username: string;
  sessionId: string;
  role: { id: number; name: string } | null;
  permissions: ReadonlySet<string>;
}

export const hasPermission = (user: AuthUser, permission: Permission): boolean =>
  user.permissions.has(permission);

export const hasAnyPermission = (user: AuthUser, permissions: readonly Permission[]): boolean =>
  permissions.some((permission) => user.permissions.has(permission));

const isSelfServicePermission = (permission: string): boolean => permission.endsWith(':own');

export const assertCanGrant = (actor: AuthUser, permissions: Iterable<string>, message?: string): void => {
  const missing = [...permissions].filter(
    (permission) => !isSelfServicePermission(permission) && !actor.permissions.has(permission),
  );

  if (missing.length) {
    throw new AppError(
      message ?? `No puedes otorgar permisos que no tienes: ${missing.join(', ')}`,
      403,
    );
  }
};

export const getAuthUser = (req: Request): AuthUser => {
  if (!req.auth) {
    throw new AppError('No autenticado', 401);
  }
  return req.auth;
};
