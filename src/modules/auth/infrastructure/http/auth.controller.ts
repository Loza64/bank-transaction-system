import { type Request, type Response } from 'express';
import { getAuthUser } from '../../../../shared/auth/auth-user';
import { toUserResponse } from '../../../user/domain/user';
import { type AuthService, type ClientContext } from '../../application/auth.service';
import {
  type ChangePasswordDto,
  type LoginDto,
  type RefreshTokenDto,
  type RegisterDto,
} from '../../application/auth.dto';

const clientContext = (req: Request): ClientContext => ({
  userAgent: req.get('user-agent')?.slice(0, 255),
  ipAddress: req.ip?.slice(0, 64),
});

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  register = async (req: Request, res: Response): Promise<void> => {
    const user = await this.authService.register(req.body as RegisterDto);
    res.status(201).json({ data: toUserResponse(user) });
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const { user, tokens } = await this.authService.login(req.body as LoginDto, clientContext(req));
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ data: { ...tokens, user: toUserResponse(user) } });
  };

  refresh = async (req: Request, res: Response): Promise<void> => {
    const { refreshToken } = req.body as RefreshTokenDto;
    const tokens = await this.authService.refresh(refreshToken, clientContext(req));
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ data: tokens });
  };

  logout = async (req: Request, res: Response): Promise<void> => {
    await this.authService.logout(getAuthUser(req));
    res.status(204).end();
  };

  logoutAll = async (req: Request, res: Response): Promise<void> => {
    await this.authService.logoutAll(getAuthUser(req));
    res.status(204).end();
  };

  me = async (req: Request, res: Response): Promise<void> => {
    const { user, permissions } = await this.authService.me(getAuthUser(req));
    res.status(200).json({ data: { ...toUserResponse(user), permissions } });
  };

  changePassword = async (req: Request, res: Response): Promise<void> => {
    await this.authService.changePassword(getAuthUser(req), req.body as ChangePasswordDto);
    res.status(204).end();
  };
}
