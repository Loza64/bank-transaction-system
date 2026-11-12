import { createHash, randomBytes } from 'node:crypto';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../errors/AppError';

export interface AccessTokenClaims {
  sub: number;
  sid: string;
}

export interface SignedAccessToken {
  token: string;
  expiresIn: number;
}

const ALGORITHM = 'HS256';

export class TokenService {
  signAccessToken(claims: AccessTokenClaims): SignedAccessToken {
    const token = jwt.sign({ sid: claims.sid }, this.secret(), {
      algorithm: ALGORITHM,
      subject: String(claims.sub),
      issuer: env.JWT_ISSUER,
      expiresIn: env.JWT_ACCESS_TTL_SECONDS,
    });

    return { token, expiresIn: env.JWT_ACCESS_TTL_SECONDS };
  }

  verifyAccessToken(token: string): AccessTokenClaims {
    let payload: string | JwtPayload;

    try {
      payload = jwt.verify(token, this.secret(), { algorithms: [ALGORITHM], issuer: env.JWT_ISSUER });
    } catch {
      throw new AppError('Token inválido o expirado', 401);
    }

    const sub = typeof payload === 'object' ? Number(payload.sub) : NaN;
    const sid: unknown = typeof payload === 'object' ? payload.sid : undefined;

    if (!Number.isInteger(sub) || typeof sid !== 'string') {
      throw new AppError('Token inválido o expirado', 401);
    }

    return { sub, sid };
  }

  generateRefreshToken(): string {
    return randomBytes(48).toString('base64url');
  }

  hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  refreshTokenExpiry(from: Date = new Date()): Date {
    return new Date(from.getTime() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  }

  private secret(): string {
    if (!env.JWT_ACCESS_SECRET) {
      throw new Error('JWT_ACCESS_SECRET no está configurada');
    }
    return env.JWT_ACCESS_SECRET;
  }
}
