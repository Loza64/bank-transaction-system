import { Router, type RequestHandler } from 'express';
import { authorize } from '../../../../shared/auth/auth.middleware';
import { PERMISSIONS as P } from '../../../../shared/auth/permissions';
import { validateDTO } from '../../../../shared/middlewares/validate-dto.middleware';
import { validateIdParam } from '../../../../shared/middlewares/validate-id-param.middleware';
import { validateQuery } from '../../../../shared/middlewares/validate-query.middleware';
import { AccountQueryDto, DateRangeQueryDto, OpenAccountDto, UpdateAccountStatusDto } from '../../application/account.dto';
import { type AccountController } from './account.controller';

/**
 * @swagger
 * tags:
 *   - name: Accounts
 *     description: Cuentas bancarias y extractos
 *
 * /api/accounts:
 *   get:
 *     summary: Lista cuentas. accounts:read ve todas; accounts:read:own solo las propias
 *     tags: [Accounts]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: pageSize, schema: { type: integer, default: 10, maximum: 100 } }
 *       - { in: query, name: userId, schema: { type: integer } }
 *       - { in: query, name: type, schema: { type: string, enum: [CHECKING, SAVINGS, INTERNAL] } }
 *       - { in: query, name: status, schema: { type: string, enum: [ACTIVE, FROZEN, CLOSED] } }
 *     responses:
 *       200: { description: Página de cuentas }
 *   post:
 *     summary: Abre una cuenta. accounts:create (para cualquier titular) o accounts:create:own (a nombre propio)
 *     tags: [Accounts]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/OpenAccountDto' }
 *     responses:
 *       201: { description: Cuenta abierta con saldo 0.00 (header Location) }
 *       422: { description: Moneda no soportada o titular bloqueado }
 *
 * /api/accounts/{id}:
 *   get:
 *     summary: Obtiene una cuenta con su saldo
 *     tags: [Accounts]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Cuenta }
 *       404: { description: No existe o no es accesible }
 *
 * /api/accounts/{id}/status:
 *   patch:
 *     summary: Congela, reactiva o cierra (solo con saldo 0). Permiso accounts:update-status
 *     tags: [Accounts]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/UpdateAccountStatusDto' }
 *     responses:
 *       200: { description: Cuenta actualizada }
 *       409: { description: La cuenta ya está cerrada }
 *       422: { description: Saldo distinto de cero al cerrar }
 *
 * /api/accounts/{id}/transactions:
 *   get:
 *     summary: Extracto (movimientos con saldo resultante). transactions:read o transactions:read:own
 *     tags: [Accounts]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: pageSize, schema: { type: integer, default: 10, maximum: 100 } }
 *       - { in: query, name: from, schema: { type: string, format: date-time } }
 *       - { in: query, name: to, schema: { type: string, format: date-time } }
 *     responses:
 *       200: { description: Página de movimientos, del más reciente al más antiguo }
 */
export const buildAccountRouter = (controller: AccountController, authenticate: RequestHandler): Router => {
  const router = Router();
  router.use(authenticate);
  router.param('id', validateIdParam);

  router.get('/', authorize(P.ACCOUNTS_READ, P.ACCOUNTS_READ_OWN), validateQuery(AccountQueryDto), controller.list);
  router.post('/', authorize(P.ACCOUNTS_CREATE, P.ACCOUNTS_CREATE_OWN), validateDTO(OpenAccountDto), controller.open);
  router.get('/:id', authorize(P.ACCOUNTS_READ, P.ACCOUNTS_READ_OWN), controller.getById);
  router.patch('/:id/status', authorize(P.ACCOUNTS_UPDATE_STATUS), validateDTO(UpdateAccountStatusDto), controller.updateStatus);
  router.get(
    '/:id/transactions',
    authorize(P.TRANSACTIONS_READ, P.TRANSACTIONS_READ_OWN),
    validateQuery(DateRangeQueryDto),
    controller.statement,
  );

  return router;
};
