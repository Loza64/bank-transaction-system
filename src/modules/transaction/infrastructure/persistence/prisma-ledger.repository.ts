import { type Account, Prisma } from '../../../../generated/prisma/client';
import { type Database } from '../../../../database/prisma.client';
import { AppError } from '../../../../shared/errors/AppError';
import { type LedgerRepository } from '../../domain/ledger.repository';
import {
  type DateRange,
  DuplicateIdempotencyKeyError,
  type PostingCommand,
  type StatementLine,
  type TransactionListParams,
  type TransactionRecord,
} from '../../domain/transaction';
import { type Pagination, createPagination } from '../../../../shared/pagination/pagination.types';

const transactionInclude = {
  entries: {
    include: { account: { select: { number: true, userId: true } } },
    orderBy: { id: 'asc' },
  },
  reversedBy: { select: { id: true } },
} satisfies Prisma.TransactionInclude;

type TransactionRow = Prisma.TransactionGetPayload<{ include: typeof transactionInclude }>;

const toRecord = (row: TransactionRow): TransactionRecord => ({
  id: row.id,
  reference: row.reference,
  type: row.type,
  status: row.status,
  amount: row.amount.toFixed(2),
  currency: row.currency,
  description: row.description,
  initiatedById: row.initiatedById,
  reversalOfId: row.reversalOfId,
  reversedById: row.reversedBy?.id ?? null,
  createdAt: row.createdAt,
  entries: row.entries.map((entry) => ({
    id: entry.id,
    accountId: entry.accountId,
    accountNumber: entry.account.number,
    accountOwnerId: entry.account.userId,
    direction: entry.direction,
    amount: entry.amount.toFixed(2),
    balanceAfter: entry.balanceAfter.toFixed(2),
    createdAt: entry.createdAt,
  })),
});

const dateFilter = ({ from, to }: DateRange): Prisma.DateTimeFilter | undefined =>
  from || to ? { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } : undefined;

const assertOperable = (account: Account, command: PostingCommand): void => {
  if (account.currency !== command.currency) {
    throw new AppError(`La cuenta ${account.number} opera en ${account.currency}, no en ${command.currency}`, 422);
  }
  if (account.status === 'CLOSED') {
    throw new AppError(`La cuenta ${account.number} está cerrada`, 422);
  }
  if (account.status === 'FROZEN' && command.type !== 'REVERSAL') {
    throw new AppError(`La cuenta ${account.number} está congelada`, 422);
  }
};

export class PrismaLedgerRepository implements LedgerRepository {
  constructor(private readonly prisma: Database) {}

  async post(command: PostingCommand): Promise<TransactionRecord> {
    if (command.debitAccountId === command.creditAccountId) {
      throw new AppError('La cuenta de origen y destino no pueden ser la misma', 422);
    }

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const ids = [command.debitAccountId, command.creditAccountId].sort((a, b) => a - b);
          await tx.$queryRaw`SELECT id FROM accounts WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;

          const accounts = await tx.account.findMany({ where: { id: { in: ids } } });
          const debit = accounts.find((account) => account.id === command.debitAccountId);
          const credit = accounts.find((account) => account.id === command.creditAccountId);

          if (!debit || !credit) {
            throw new AppError('Cuenta no encontrada', 404);
          }
          assertOperable(debit, command);
          assertOperable(credit, command);

          const amount = new Prisma.Decimal(command.amount);
          if (debit.type !== 'INTERNAL' && debit.balance.lessThan(amount)) {
            throw new AppError(`Fondos insuficientes en la cuenta ${debit.number}`, 422);
          }

          if (command.reversalOfId !== undefined) {
            const { count } = await tx.transaction.updateMany({
              where: { id: command.reversalOfId, status: 'COMPLETED' },
              data: { status: 'REVERSED' },
            });
            if (count === 0) {
              throw new AppError('La transacción ya fue reversada', 409);
            }
          }

          const debited = await tx.account.update({
            where: { id: debit.id },
            data: { balance: { decrement: amount } },
            select: { balance: true },
          });
          const credited = await tx.account.update({
            where: { id: credit.id },
            data: { balance: { increment: amount } },
            select: { balance: true },
          });

          const created = await tx.transaction.create({
            data: {
              type: command.type,
              amount,
              currency: command.currency,
              description: command.description,
              idempotencyKey: command.idempotencyKey,
              initiatedById: command.initiatedById,
              reversalOfId: command.reversalOfId,
              entries: {
                create: [
                  { accountId: debit.id, direction: 'DEBIT', amount, balanceAfter: debited.balance },
                  { accountId: credit.id, direction: 'CREDIT', amount, balanceAfter: credited.balance },
                ],
              },
            },
            include: transactionInclude,
          });

          return toRecord(created);
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          maxWait: 10_000,
          timeout: 15_000,
        },
      );
    } catch (err) {
      if (command.idempotencyKey && err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new DuplicateIdempotencyKeyError();
      }
      throw err;
    }
  }

  async findById(id: number): Promise<TransactionRecord | null> {
    const row = await this.prisma.transaction.findUnique({ where: { id }, include: transactionInclude });
    return row ? toRecord(row) : null;
  }

  async findByIdempotencyKey(initiatedById: number, idempotencyKey: string): Promise<TransactionRecord | null> {
    const row = await this.prisma.transaction.findUnique({
      where: { initiatedById_idempotencyKey: { initiatedById, idempotencyKey } },
      include: transactionInclude,
    });
    return row ? toRecord(row) : null;
  }

  async list(params: TransactionListParams): Promise<Pagination<TransactionRecord>> {
    const { page, pageSize, type, accountId, accountOwnerId } = params;
    const entryFilters: Prisma.LedgerEntryWhereInput[] = [];
    if (accountId !== undefined) {
      entryFilters.push({ accountId });
    }
    if (accountOwnerId !== undefined) {
      entryFilters.push({ account: { userId: accountOwnerId } });
    }

    const where: Prisma.TransactionWhereInput = {
      ...(type ? { type } : {}),
      ...(dateFilter(params) ? { createdAt: dateFilter(params) } : {}),
      AND: entryFilters.map((filter) => ({ entries: { some: filter } })),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.transaction.findMany({
        where,
        include: transactionInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.transaction.count({ where }),
    ]);

    return createPagination(rows.map(toRecord), page, pageSize, total);
  }

  async statement(
    accountId: number,
    params: DateRange & { page: number; pageSize: number },
  ): Promise<Pagination<StatementLine>> {
    const where: Prisma.LedgerEntryWhereInput = {
      accountId,
      ...(dateFilter(params) ? { createdAt: dateFilter(params) } : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.ledgerEntry.findMany({
        where,
        include: { transaction: { select: { reference: true, type: true, status: true, description: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (params.page - 1) * params.pageSize,
        take: params.pageSize,
      }),
      this.prisma.ledgerEntry.count({ where }),
    ]);

    const items = rows.map(
      (row): StatementLine => ({
        entryId: row.id,
        transactionId: row.transactionId,
        reference: row.transaction.reference,
        type: row.transaction.type,
        status: row.transaction.status,
        direction: row.direction,
        amount: row.amount.toFixed(2),
        balanceAfter: row.balanceAfter.toFixed(2),
        description: row.transaction.description,
        createdAt: row.createdAt,
      }),
    );

    return createPagination(items, params.page, params.pageSize, total);
  }
}
