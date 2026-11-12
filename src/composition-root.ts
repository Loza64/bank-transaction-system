import {
  asClass,
  asValue,
  createContainer,
  InjectionMode,
  Lifetime,
  type AwilixContainer,
} from 'awilix';
import { prisma, type Database } from './database/prisma.client';
import { redis, type RedisClient } from './shared/cache/redis.client';
import { TokenService } from './shared/auth/token.service';

import { type SessionRepository } from './modules/auth/domain/session.repository';
import { PrismaSessionRepository } from './modules/auth/infrastructure/persistence/prisma-session.repository';
import { AuthService } from './modules/auth/application/auth.service';
import { AuthController } from './modules/auth/infrastructure/http/auth.controller';

import { type UserRepository } from './modules/user/domain/user.repository';
import { PrismaUserRepository } from './modules/user/infrastructure/persistence/prisma-user.repository';
import { UserService } from './modules/user/application/user.service';
import { UserController } from './modules/user/infrastructure/http/user.controller';

import { type RoleRepository } from './modules/role/domain/role.repository';
import { PrismaRoleRepository } from './modules/role/infrastructure/persistence/prisma-role.repository';
import { RoleService } from './modules/role/application/role.service';
import { RoleController } from './modules/role/infrastructure/http/role.controller';

import { type AccountRepository } from './modules/account/domain/account.repository';
import { PrismaAccountRepository } from './modules/account/infrastructure/persistence/prisma-account.repository';
import { AccountService } from './modules/account/application/account.service';
import { AccountController } from './modules/account/infrastructure/http/account.controller';

import { type LedgerRepository } from './modules/transaction/domain/ledger.repository';
import { PrismaLedgerRepository } from './modules/transaction/infrastructure/persistence/prisma-ledger.repository';
import { type IdempotencyStore } from './modules/transaction/domain/idempotency.store';
import { RedisIdempotencyStore } from './modules/transaction/infrastructure/idempotency/redis-idempotency.store';
import { TransactionService } from './modules/transaction/application/transaction.service';
import { TransactionController } from './modules/transaction/infrastructure/http/transaction.controller';

export interface Cradle {
  prisma: Database;
  redis: RedisClient;
  idempotencyStore: IdempotencyStore;
  tokenService: TokenService;

  sessionRepository: SessionRepository;
  userRepository: UserRepository;
  roleRepository: RoleRepository;
  accountRepository: AccountRepository;
  ledgerRepository: LedgerRepository;

  authService: AuthService;
  userService: UserService;
  roleService: RoleService;
  accountService: AccountService;
  transactionService: TransactionService;

  authController: AuthController;
  userController: UserController;
  roleController: RoleController;
  accountController: AccountController;
  transactionController: TransactionController;
}

export type Container = AwilixContainer<Cradle>;

const singleton = { lifetime: Lifetime.SINGLETON } as const;

export const buildContainer = (database: Database = prisma, redisClient: RedisClient = redis): Container => {
  const container = createContainer<Cradle>({
    injectionMode: InjectionMode.CLASSIC,
  });

  container.register({
    prisma: asValue(database),
    redis: asValue(redisClient),
    idempotencyStore: asClass(RedisIdempotencyStore, singleton),
    tokenService: asClass(TokenService, singleton),

    sessionRepository: asClass(PrismaSessionRepository, singleton),
    userRepository: asClass(PrismaUserRepository, singleton),
    roleRepository: asClass(PrismaRoleRepository, singleton),
    accountRepository: asClass(PrismaAccountRepository, singleton),
    ledgerRepository: asClass(PrismaLedgerRepository, singleton),

    authService: asClass(AuthService, singleton),
    userService: asClass(UserService, singleton),
    roleService: asClass(RoleService, singleton),
    accountService: asClass(AccountService, singleton),
    transactionService: asClass(TransactionService, singleton),

    authController: asClass(AuthController, singleton),
    userController: asClass(UserController, singleton),
    roleController: asClass(RoleController, singleton),
    accountController: asClass(AccountController, singleton),
    transactionController: asClass(TransactionController, singleton),
  });

  return container;
};
