import { type AuthUser } from '../../../shared/auth/auth-user';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { type AccountRecord, generateAccountNumber } from '../../account/domain/account';
import { type AccountRepository } from '../../account/domain/account.repository';
import { type IdempotencyRecord, type IdempotencyStore } from '../domain/idempotency.store';
import { type LedgerRepository } from '../domain/ledger.repository';
import { DuplicateIdempotencyKeyError, type PostingCommand, type TransactionRecord } from '../domain/transaction';
import { TransactionService } from './transaction.service';
import { createPagination } from '../../../shared/pagination/pagination.types';

const account = (overrides: Partial<AccountRecord>): AccountRecord => ({
  id: 1,
  number: generateAccountNumber(),
  userId: 10,
  type: 'CHECKING',
  currency: 'USD',
  balance: '0.00',
  status: 'ACTIVE',
  createdAt: new Date(),
  updatedAt: new Date(),
  closedAt: null,
  ...overrides,
});

const actor = (id: number, permissions: string[]): AuthUser => ({
  id,
  username: `user${id}`,
  sessionId: 'sid',
  role: null,
  permissions: new Set(permissions),
});

const recordFrom = (command: PostingCommand, id = 99): TransactionRecord => ({
  id,
  reference: 'ref',
  type: command.type,
  status: 'COMPLETED',
  amount: command.amount,
  currency: command.currency,
  description: command.description,
  initiatedById: command.initiatedById,
  reversalOfId: command.reversalOfId ?? null,
  reversedById: null,
  createdAt: new Date(),
  entries: [
    { id: 1, accountId: command.debitAccountId, accountNumber: 'x', accountOwnerId: null, direction: 'DEBIT', amount: command.amount, balanceAfter: '0.00', createdAt: new Date() },
    { id: 2, accountId: command.creditAccountId, accountNumber: 'y', accountOwnerId: null, direction: 'CREDIT', amount: command.amount, balanceAfter: '0.00', createdAt: new Date() },
  ],
});

const inMemoryIdempotencyStore = (): jest.Mocked<IdempotencyStore> => {
  const records = new Map<string, IdempotencyRecord>();
  const id = (userId: number, key: string): string => `${userId}:${key}`;
  return {
    acquire: jest.fn(async (userId: number, key: string, fingerprint: string) => {
      const existing = records.get(id(userId, key));
      if (existing) {
        return existing;
      }
      records.set(id(userId, key), { status: 'processing', fingerprint });
      return null;
    }),
    complete: jest.fn(async (userId: number, key: string, fingerprint: string, transactionId: number) => {
      records.set(id(userId, key), { status: 'completed', fingerprint, transactionId });
    }),
    release: jest.fn(async (userId: number, key: string) => {
      records.delete(id(userId, key));
    }),
  };
};

describe('TransactionService', () => {
  const vault = account({ id: 100, type: 'INTERNAL', userId: null });
  const alice = account({ id: 1, userId: 10 });
  const bob = account({ id: 2, userId: 20 });
  const byNumber = new Map([alice, bob, vault].map((a) => [a.number, a]));

  let ledger: jest.Mocked<LedgerRepository>;
  let accounts: jest.Mocked<AccountRepository>;
  let store: jest.Mocked<IdempotencyStore>;
  let service: TransactionService;

  beforeEach(() => {
    ledger = {
      post: jest.fn(async (command: PostingCommand) => recordFrom(command)),
      findById: jest.fn(),
      findByIdempotencyKey: jest.fn().mockResolvedValue(null),
      list: jest.fn(),
      statement: jest.fn(),
    };
    accounts = {
      create: jest.fn(),
      findById: jest.fn(),
      findByNumber: jest.fn(async (number: string) => byNumber.get(number) ?? null),
      findInternalByCurrency: jest.fn().mockResolvedValue(vault),
      list: jest.fn(),
      updateStatus: jest.fn(),
      closeIfZeroBalance: jest.fn(),
    };
    store = inMemoryIdempotencyStore();
    service = new TransactionService(ledger, accounts, store);
  });

  it('posts a deposit as DEBIT vault / CREDIT customer with a normalized amount', async () => {
    const teller = actor(5, [PERMISSIONS.TRANSACTIONS_DEPOSIT]);

    await service.deposit(teller, { accountNumber: alice.number, amount: '50.5' });

    expect(ledger.post).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'DEPOSIT', amount: '50.50', debitAccountId: vault.id, creditAccountId: alice.id, initiatedById: 5 }),
    );
  });

  it('lets a customer transfer only from an account they own', async () => {
    const customer = actor(10, [PERMISSIONS.TRANSACTIONS_TRANSFER_OWN]);

    await expect(
      service.transfer(customer, { sourceAccountNumber: bob.number, destinationAccountNumber: alice.number, amount: '1' }),
    ).rejects.toMatchObject({ statusCode: 403 });

    await service.transfer(customer, { sourceAccountNumber: alice.number, destinationAccountNumber: bob.number, amount: '1' });
    expect(ledger.post).toHaveBeenCalledTimes(1);
  });

  it('never lets money move to or from an internal account through the API', async () => {
    const teller = actor(5, [PERMISSIONS.TRANSACTIONS_TRANSFER]);

    await expect(
      service.transfer(teller, { sourceAccountNumber: vault.number, destinationAccountNumber: alice.number, amount: '1' }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('rejects transfers between accounts in different currencies', async () => {
    const eur = account({ id: 3, currency: 'EUR' });
    byNumber.set(eur.number, eur);
    const teller = actor(5, [PERMISSIONS.TRANSACTIONS_TRANSFER]);

    await expect(
      service.transfer(teller, { sourceAccountNumber: alice.number, destinationAccountNumber: eur.number, amount: '1' }),
    ).rejects.toMatchObject({ statusCode: 422 });
  });

  describe('idempotency (Redis)', () => {
    const teller = actor(5, [PERMISSIONS.TRANSACTIONS_DEPOSIT]);
    const deposit = (amount: string) =>
      service.deposit(teller, { accountNumber: alice.number, amount }, 'key-12345678');

    it('stores the result and replays a retry without moving money again', async () => {
      const first = await deposit('10');
      ledger.findById.mockResolvedValue(first.transaction);

      const retry = await deposit('10.00');

      expect(retry).toEqual({ transaction: first.transaction, replayed: true });
      expect(ledger.post).toHaveBeenCalledTimes(1);
      expect(ledger.findByIdempotencyKey).toHaveBeenCalledTimes(1);
    });

    it('rejects reusing the key for a different operation', async () => {
      await deposit('10');

      await expect(deposit('11')).rejects.toMatchObject({ statusCode: 422 });
      expect(ledger.post).toHaveBeenCalledTimes(1);
    });

    it('rejects a concurrent request while the first one is still processing', async () => {
      let finish!: () => void;
      ledger.post.mockImplementationOnce(
        (command) => new Promise((resolve) => { finish = () => resolve(recordFrom(command)); }),
      );

      const first = deposit('10');
      await new Promise<void>((resolve) => {
        setImmediate(resolve);
      });
      await expect(deposit('10')).rejects.toMatchObject({ statusCode: 409 });

      finish();
      await expect(first).resolves.toMatchObject({ replayed: false });
      expect(ledger.post).toHaveBeenCalledTimes(1);
    });

    it('releases the key when the operation fails so the client can retry', async () => {
      ledger.post.mockRejectedValueOnce(new Error('Fondos insuficientes'));

      await expect(deposit('10')).rejects.toThrow('Fondos insuficientes');
      expect(store.release).toHaveBeenCalledWith(5, 'key-12345678');

      await expect(deposit('10')).resolves.toMatchObject({ replayed: false });
    });

    it('falls back to the database when Redis lost the key', async () => {
      const previous = recordFrom({
        type: 'DEPOSIT', amount: '10.00', currency: 'USD', description: null, idempotencyKey: 'key-12345678',
        initiatedById: 5, debitAccountId: vault.id, creditAccountId: alice.id,
      });
      ledger.findByIdempotencyKey.mockResolvedValue(previous);

      await expect(deposit('10')).resolves.toEqual({ transaction: previous, replayed: true });
      expect(ledger.post).not.toHaveBeenCalled();
      expect(store.complete).toHaveBeenCalledWith(5, 'key-12345678', expect.any(String), previous.id);
    });

    it('resolves a database unique-key race as a replay', async () => {
      const winner = recordFrom({
        type: 'DEPOSIT', amount: '10.00', currency: 'USD', description: null, idempotencyKey: 'key-12345678',
        initiatedById: 5, debitAccountId: vault.id, creditAccountId: alice.id,
      });
      ledger.post.mockRejectedValueOnce(new DuplicateIdempotencyKeyError());
      ledger.findByIdempotencyKey.mockResolvedValueOnce(null).mockResolvedValueOnce(winner);

      await expect(deposit('10')).resolves.toEqual({ transaction: winner, replayed: true });
    });
  });

  it('reverses a transaction with the mirrored entries', async () => {
    const manager = actor(7, [PERMISSIONS.TRANSACTIONS_REVERSE]);
    const original = recordFrom({
      type: 'TRANSFER', amount: '25.00', currency: 'USD', description: null, idempotencyKey: null,
      initiatedById: 10, debitAccountId: alice.id, creditAccountId: bob.id,
    }, 42);
    ledger.findById.mockResolvedValue(original);

    await service.reverse(manager, 42, { reason: 'Fraude confirmado' });

    expect(ledger.post).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'REVERSAL', amount: '25.00', debitAccountId: bob.id, creditAccountId: alice.id, reversalOfId: 42 }),
    );
  });

  it('does not reverse twice', async () => {
    const manager = actor(7, [PERMISSIONS.TRANSACTIONS_REVERSE]);
    ledger.findById.mockResolvedValue({ ...recordFrom({
      type: 'DEPOSIT', amount: '1.00', currency: 'USD', description: null, idempotencyKey: null,
      initiatedById: 5, debitAccountId: vault.id, creditAccountId: alice.id,
    }), status: 'REVERSED' });

    await expect(service.reverse(manager, 1, { reason: 'Otra vez' })).rejects.toMatchObject({ statusCode: 409 });
  });

  it('restricts customers to their own transactions when listing', async () => {
    const customer = actor(10, [PERMISSIONS.TRANSACTIONS_READ_OWN]);
    ledger.list.mockResolvedValue(createPagination([], 1, 10, 0));

    await service.list(customer, { page: 1, pageSize: 10 });

    expect(ledger.list).toHaveBeenCalledWith(expect.objectContaining({ accountOwnerId: 10 }));
  });
});
