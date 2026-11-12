import { buildContainer } from './composition-root';
import { AccountController } from './modules/account/infrastructure/http/account.controller';
import { AuthController } from './modules/auth/infrastructure/http/auth.controller';
import { RoleController } from './modules/role/infrastructure/http/role.controller';
import { TransactionController } from './modules/transaction/infrastructure/http/transaction.controller';
import { UserController } from './modules/user/infrastructure/http/user.controller';

describe('buildContainer', () => {
  it('resolves controllers and shares singletons', () => {
    const container = buildContainer();

    expect(container.resolve('authController')).toBeInstanceOf(AuthController);
    expect(container.resolve('userController')).toBeInstanceOf(UserController);
    expect(container.resolve('roleController')).toBeInstanceOf(RoleController);
    expect(container.resolve('accountController')).toBeInstanceOf(AccountController);
    expect(container.resolve('transactionController')).toBeInstanceOf(TransactionController);

    expect(container.resolve('userController')).toBe(container.resolve('userController'));
    expect(container.resolve('ledgerRepository')).toBe(container.resolve('ledgerRepository'));
    expect(container.resolve('prisma')).toBe(container.resolve('prisma'));
  });
});
