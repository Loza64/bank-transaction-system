import 'express';
import { type AuthUser } from '../../shared/auth/auth-user';

declare global {
  namespace Express {
    interface Request {
      validatedQuery?: unknown;
      auth?: AuthUser;
    }
  }
}
