import { Router, type RequestHandler } from 'express';
import { authorize } from '../../../../shared/auth/auth.middleware';
import { PERMISSIONS as P } from '../../../../shared/auth/permissions';
import { validateDTO } from '../../../../shared/middlewares/validate-dto.middleware';
import { validateIdParam } from '../../../../shared/middlewares/validate-id-param.middleware';
import { validateQuery } from '../../../../shared/middlewares/validate-query.middleware';
import { DepositDto, ReversalDto, TransactionQueryDto, TransferDto, WithdrawalDto } from '../../application/transaction.dto';
import { type TransactionController } from './transaction.controller';

/**
 * @swagger
 * tags:
 *   - name: Transactions
 *     description: Depósitos, retiros, transferencias, reversos e historial
 *
 * components:
 *   parameters:
 *     IdempotencyKey:
 *       in: header
 *       name: Idempotency-Key
 *       required: false
 *       description: Clave única por operación (UUID recomendado). Un reintento con la misma clave devuelve la transacción original (200 + Idempotent-Replayed) sin mover dinero dos veces. Mientras la primera sigue en curso, otra petición con la misma clave recibe 409; con otra operación, 422.
 *       schema: { type: string, minLength: 8, maxLength: 100 }
 *
 * /api/deposits:
 *   post:
 *     summary: Depósito en ventanilla. Permiso transactions:deposit
 *     tags: [Transactions]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/DepositDto' }
 *     responses:
 *       201: { description: Transacción registrada }
 *       200: { description: Reintento idempotente (misma Idempotency-Key) }
 *       422: { description: Cuenta congelada/cerrada o regla de negocio }
 *
 * /api/withdrawals:
 *   post:
 *     summary: Retiro en ventanilla. Permiso transactions:withdraw
 *     tags: [Transactions]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/WithdrawalDto' }
 *     responses:
 *       201: { description: Transacción registrada }
 *       422: { description: Fondos insuficientes u otra regla de negocio }
 *
 * /api/transfers:
 *   post:
 *     summary: Transferencia entre cuentas. transactions:transfer (cualquier origen) o transactions:transfer:own (origen propio)
 *     tags: [Transactions]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/TransferDto' }
 *     responses:
 *       201: { description: Transacción registrada }
 *       403: { description: La cuenta de origen no es del usuario }
 *       422: { description: Fondos insuficientes, monedas distintas u otra regla }
 *
 * /api/transactions:
 *   get:
 *     summary: Historial. transactions:read ve todo; transactions:read:own solo lo que toca sus cuentas
 *     tags: [Transactions]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: pageSize, schema: { type: integer, default: 10, maximum: 100 } }
 *       - { in: query, name: type, schema: { type: string, enum: [DEPOSIT, WITHDRAWAL, TRANSFER, REVERSAL] } }
 *       - { in: query, name: accountNumber, schema: { type: string } }
 *       - { in: query, name: from, schema: { type: string, format: date-time } }
 *       - { in: query, name: to, schema: { type: string, format: date-time } }
 *     responses:
 *       200: { description: Página de transacciones con sus asientos }
 *
 * /api/transactions/{id}:
 *   get:
 *     summary: Detalle de una transacción con sus asientos contables
 *     tags: [Transactions]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Transacción }
 *       404: { description: No existe o no es accesible }
 *
 * /api/transactions/{id}/reversals:
 *   post:
 *     summary: Reversa una transacción con un asiento espejo. Permiso transactions:reverse
 *     tags: [Transactions]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *       - { $ref: '#/components/parameters/IdempotencyKey' }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ReversalDto' }
 *     responses:
 *       201: { description: Transacción de reverso registrada }
 *       409: { description: Ya fue reversada }
 *       422: { description: Fondos insuficientes en la cuenta a debitar o regla de negocio }
 */
export const buildTransactionRouter = (controller: TransactionController, authenticate: RequestHandler): Router => {
  const router = Router();
  router.use(['/deposits', '/withdrawals', '/transfers', '/transactions'], authenticate);
  router.param('id', validateIdParam);

  router.post('/deposits', authorize(P.TRANSACTIONS_DEPOSIT), validateDTO(DepositDto), controller.deposit);
  router.post('/withdrawals', authorize(P.TRANSACTIONS_WITHDRAW), validateDTO(WithdrawalDto), controller.withdraw);
  router.post(
    '/transfers',
    authorize(P.TRANSACTIONS_TRANSFER, P.TRANSACTIONS_TRANSFER_OWN),
    validateDTO(TransferDto),
    controller.transfer,
  );

  router.get(
    '/transactions',
    authorize(P.TRANSACTIONS_READ, P.TRANSACTIONS_READ_OWN),
    validateQuery(TransactionQueryDto),
    controller.list,
  );
  router.get('/transactions/:id', authorize(P.TRANSACTIONS_READ, P.TRANSACTIONS_READ_OWN), controller.getById);
  router.post(
    '/transactions/:id/reversals',
    authorize(P.TRANSACTIONS_REVERSE),
    validateDTO(ReversalDto),
    controller.reverse,
  );

  return router;
};
