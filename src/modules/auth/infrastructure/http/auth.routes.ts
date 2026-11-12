import { Router, type RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { validateDTO } from '../../../../shared/middlewares/validate-dto.middleware';
import { ChangePasswordDto, LoginDto, RefreshTokenDto, RegisterDto } from '../../application/auth.dto';
import { type AuthController } from './auth.controller';

const credentialsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { status: 429, message: 'Demasiados intentos. Intenta de nuevo en unos minutos.' },
});

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { status: 429, message: 'Demasiadas solicitudes. Intenta de nuevo en unos minutos.' },
});

/**
 * @swagger
 * tags:
 *   - name: Auth
 *     description: Registro, inicio de sesión y gestión de la sesión actual
 *
 * /api/auth/register:
 *   post:
 *     summary: Auto-registro de clientes (rol CUSTOMER)
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/RegisterDto' }
 *     responses:
 *       201: { description: Cliente registrado }
 *       409: { description: Username o email duplicado }
 *
 * /api/auth/login:
 *   post:
 *     summary: Inicia sesión con username o email. Devuelve access token (15 min) y refresh token
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/LoginDto' }
 *     responses:
 *       200: { description: Tokens y datos del usuario }
 *       401: { description: Credenciales inválidas }
 *       403: { description: Usuario bloqueado }
 *       429: { description: Demasiados intentos }
 *
 * /api/auth/refresh:
 *   post:
 *     summary: Rota el refresh token y emite un nuevo access token
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/RefreshTokenDto' }
 *     responses:
 *       200: { description: Nuevos tokens }
 *       401: { description: Token inválido, expirado o reutilizado (se cierran todas las sesiones) }
 *
 * /api/auth/logout:
 *   post:
 *     summary: Cierra la sesión actual
 *     tags: [Auth]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       204: { description: Sesión cerrada }
 *
 * /api/auth/logout-all:
 *   post:
 *     summary: Cierra todas las sesiones del usuario en todos los dispositivos
 *     tags: [Auth]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       204: { description: Sesiones cerradas }
 *
 * /api/auth/me:
 *   get:
 *     summary: Perfil del usuario autenticado con sus permisos efectivos
 *     tags: [Auth]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Usuario y permisos }
 *
 * /api/auth/me/password:
 *   put:
 *     summary: Cambia la contraseña propia y cierra las demás sesiones
 *     tags: [Auth]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ChangePasswordDto' }
 *     responses:
 *       204: { description: Contraseña cambiada }
 *       422: { description: Contraseña actual incorrecta }
 */
export const buildAuthRouter = (controller: AuthController, authenticate: RequestHandler): Router => {
  const router = Router();

  router.post('/register', credentialsLimiter, validateDTO(RegisterDto), controller.register);
  router.post('/login', credentialsLimiter, validateDTO(LoginDto), controller.login);
  router.post('/refresh', refreshLimiter, validateDTO(RefreshTokenDto), controller.refresh);

  router.post('/logout', authenticate, controller.logout);
  router.post('/logout-all', authenticate, controller.logoutAll);
  router.get('/me', authenticate, controller.me);
  router.put('/me/password', authenticate, credentialsLimiter, validateDTO(ChangePasswordDto), controller.changePassword);

  return router;
};
