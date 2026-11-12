import { type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { AppError } from '../errors/AppError';
import { type AuthUser } from './auth-user';
import { type Permission } from './permissions';

export interface AccessTokenAuthenticator {
  authenticate(accessToken: string): Promise<AuthUser>;
}

const extractBearerToken = (req: Request): string | null => {
  const header = req.headers.authorization;
  if (!header) {
    return null;
  }
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
};

export const buildAuthenticate = (authenticator: AccessTokenAuthenticator): RequestHandler =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const token = extractBearerToken(req);

    if (!token) {
      res.setHeader('WWW-Authenticate', 'Bearer');
      throw new AppError('Se requiere un token de acceso (Authorization: Bearer <token>)', 401);
    }

    req.auth = await authenticator.authenticate(token);
    next();
  };

export const authorize = (...permissions: Permission[]): RequestHandler =>
  (req: Request, _res: Response, next: NextFunction): void => {
    const user = req.auth;

    if (!user) {
      throw new AppError('No autenticado', 401);
    }
    if (!permissions.some((permission) => user.permissions.has(permission))) {
      throw new AppError('No tienes permiso para realizar esta acción', 403);
    }

    next();
  };
