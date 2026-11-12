import { type AuthUser } from '../../../shared/auth/auth-user';
import { type AccessTokenAuthenticator } from '../../../shared/auth/auth.middleware';
import { type TokenService } from '../../../shared/auth/token.service';
import { AppError } from '../../../shared/errors/AppError';
import { comparePass, encryptPass } from '../../../shared/utils/bcrypt.util';
import { effectivePermissions } from '../../role/domain/role';
import { type UserService } from '../../user/application/user.service';
import { type UserRecord } from '../../user/domain/user';
import { type UserRepository } from '../../user/domain/user.repository';
import { type SessionRepository } from '../domain/session.repository';
import { type ChangePasswordDto, type LoginDto, type RegisterDto } from './auth.dto';

export interface ClientContext {
  userAgent?: string;
  ipAddress?: string;
}

export interface AuthTokens {
  tokenType: 'Bearer';
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

const INVALID_CREDENTIALS = 'Credenciales inválidas';
const INVALID_SESSION = 'Sesión inválida o expirada. Inicia sesión de nuevo.';

let dummyHash: Promise<string> | undefined;
const getDummyHash = (): Promise<string> => (dummyHash ??= encryptPass('dummy-password-for-timing'));

export class AuthService implements AccessTokenAuthenticator {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly userService: UserService,
    private readonly sessionRepository: SessionRepository,
    private readonly tokenService: TokenService,
  ) {}

  register(dto: RegisterDto): Promise<UserRecord> {
    return this.userService.registerCustomer(dto);
  }

  async login(dto: LoginDto, context: ClientContext): Promise<{ user: UserRecord; tokens: AuthTokens }> {
    const user = await this.userRepository.findByIdentifier(dto.identifier);
    const passwordMatches = await comparePass(dto.password, user?.password ?? (await getDummyHash()));

    if (!user || !passwordMatches) {
      throw new AppError(INVALID_CREDENTIALS, 401);
    }
    if (user.blocked) {
      throw new AppError('El usuario está bloqueado. Contacta a tu sucursal.', 403);
    }

    const { password: _password, ...publicUser } = user;
    const tokens = await this.openSession(user.id, context);
    return { user: publicUser, tokens };
  }

  async refresh(refreshToken: string, context: ClientContext): Promise<AuthTokens> {
    const session = await this.sessionRepository.findByTokenHash(this.tokenService.hashToken(refreshToken));

    if (!session) {
      throw new AppError(INVALID_SESSION, 401);
    }
    if (session.revokedAt) {
      await this.sessionRepository.revokeAllForUser(session.userId);
      throw new AppError(INVALID_SESSION, 401);
    }
    if (session.expiresAt <= new Date()) {
      throw new AppError(INVALID_SESSION, 401);
    }

    const principal = await this.sessionRepository.findPrincipal(session.id);
    if (!principal || principal.user.blocked || principal.user.deletedAt) {
      await this.sessionRepository.revoke(session.id);
      throw new AppError(INVALID_SESSION, 401);
    }

    const nextRefreshToken = this.tokenService.generateRefreshToken();
    const next = await this.sessionRepository.rotate(session.id, {
      userId: session.userId,
      tokenHash: this.tokenService.hashToken(nextRefreshToken),
      expiresAt: this.tokenService.refreshTokenExpiry(),
      ...context,
    });

    if (!next) {
      await this.sessionRepository.revokeAllForUser(session.userId);
      throw new AppError(INVALID_SESSION, 401);
    }

    return this.buildTokens(session.userId, next.id, next.expiresAt, nextRefreshToken);
  }

  logout(actor: AuthUser): Promise<void> {
    return this.sessionRepository.revoke(actor.sessionId);
  }

  logoutAll(actor: AuthUser): Promise<void> {
    return this.sessionRepository.revokeAllForUser(actor.id);
  }

  async authenticate(accessToken: string): Promise<AuthUser> {
    const claims = this.tokenService.verifyAccessToken(accessToken);
    const principal = await this.sessionRepository.findPrincipal(claims.sid);

    if (
      principal?.user.id !== claims.sub ||
      principal.session.revokedAt ||
      principal.session.expiresAt <= new Date() ||
      principal.user.blocked ||
      principal.user.deletedAt
    ) {
      throw new AppError(INVALID_SESSION, 401);
    }

    const { user, session } = principal;
    return {
      id: user.id,
      username: user.username,
      sessionId: session.id,
      role: user.role ? { id: user.role.id, name: user.role.name } : null,
      permissions: new Set(effectivePermissions(user.role)),
    };
  }

  async me(actor: AuthUser): Promise<{ user: UserRecord; permissions: string[] }> {
    const user = await this.userRepository.findById(actor.id);
    if (!user) {
      throw new AppError('Usuario no encontrado', 404);
    }
    return { user, permissions: [...actor.permissions].sort() };
  }

  async changePassword(actor: AuthUser, dto: ChangePasswordDto): Promise<void> {
    const user = await this.userRepository.findByIdWithPassword(actor.id);
    if (!user || !(await comparePass(dto.currentPassword, user.password))) {
      throw new AppError('La contraseña actual es incorrecta', 422);
    }
    if (await comparePass(dto.newPassword, user.password)) {
      throw new AppError('La nueva contraseña debe ser distinta de la actual', 422);
    }

    await this.userRepository.update(actor.id, { passwordHash: await encryptPass(dto.newPassword) });
    await this.sessionRepository.revokeAllForUser(actor.id, actor.sessionId);
  }

  private async openSession(userId: number, context: ClientContext): Promise<AuthTokens> {
    const refreshToken = this.tokenService.generateRefreshToken();
    const session = await this.sessionRepository.create({
      userId,
      tokenHash: this.tokenService.hashToken(refreshToken),
      expiresAt: this.tokenService.refreshTokenExpiry(),
      ...context,
    });
    return this.buildTokens(userId, session.id, session.expiresAt, refreshToken);
  }

  private buildTokens(userId: number, sessionId: string, expiresAt: Date, refreshToken: string): AuthTokens {
    const access = this.tokenService.signAccessToken({ sub: userId, sid: sessionId });
    return {
      tokenType: 'Bearer',
      accessToken: access.token,
      expiresIn: access.expiresIn,
      refreshToken,
      refreshTokenExpiresAt: expiresAt,
    };
  }
}
