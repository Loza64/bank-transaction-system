import { Router } from 'express';
import { type Container } from '../../composition-root';
import { buildAuthenticate } from '../../shared/auth/auth.middleware';
import { buildHealthRouter } from '../../modules/health/infrastructure/http/health.routes';
import { buildAuthRouter } from '../../modules/auth/infrastructure/http/auth.routes';
import { buildUserRouter } from '../../modules/user/infrastructure/http/user.routes';
import { buildPermissionRouter, buildRoleRouter } from '../../modules/role/infrastructure/http/role.routes';
import { buildAccountRouter } from '../../modules/account/infrastructure/http/account.routes';
import { buildTransactionRouter } from '../../modules/transaction/infrastructure/http/transaction.routes';

export const buildApiRouter = (container: Container): Router => {
  const router = Router();
  const authenticate = buildAuthenticate(container.resolve('authService'));

  router.use('/health', buildHealthRouter(container.resolve('prisma'), container.resolve('redis')));
  router.use('/auth', buildAuthRouter(container.resolve('authController'), authenticate));
  router.use('/users', buildUserRouter(container.resolve('userController'), authenticate));
  router.use('/roles', buildRoleRouter(container.resolve('roleController'), authenticate));
  router.use('/permissions', buildPermissionRouter(container.resolve('roleController'), authenticate));
  router.use('/accounts', buildAccountRouter(container.resolve('accountController'), authenticate));
  router.use(buildTransactionRouter(container.resolve('transactionController'), authenticate));

  return router;
};
