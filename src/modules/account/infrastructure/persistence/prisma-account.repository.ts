import { type Account, type Prisma } from '../../../../generated/prisma/client';
import { type Database } from '../../../../database/prisma.client';
import {
  type AccountListParams,
  type AccountRecord,
  type AccountStatus,
  type AccountType,
} from '../../domain/account';
import { type AccountRepository } from '../../domain/account.repository';
import { type Pagination, createPagination } from '../../../../shared/pagination/pagination.types';

export const toAccountRecord = (row: Account): AccountRecord => ({
  id: row.id,
  number: row.number,
  userId: row.userId,
  type: row.type,
  currency: row.currency,
  balance: row.balance.toFixed(2),
  status: row.status,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
  closedAt: row.closedAt,
});

export class PrismaAccountRepository implements AccountRepository {
  constructor(private readonly prisma: Database) {}

  async create(data: { number: string; userId: number | null; type: AccountType; currency: string }): Promise<AccountRecord> {
    return toAccountRecord(await this.prisma.account.create({ data }));
  }

  async findById(id: number): Promise<AccountRecord | null> {
    const row = await this.prisma.account.findUnique({ where: { id } });
    return row ? toAccountRecord(row) : null;
  }

  async findByNumber(number: string): Promise<AccountRecord | null> {
    const row = await this.prisma.account.findUnique({ where: { number } });
    return row ? toAccountRecord(row) : null;
  }

  async findInternalByCurrency(currency: string): Promise<AccountRecord | null> {
    const row = await this.prisma.account.findFirst({
      where: { type: 'INTERNAL', currency, status: 'ACTIVE' },
      orderBy: { id: 'asc' },
    });
    return row ? toAccountRecord(row) : null;
  }

  async list({ page, pageSize, userId, type, status }: AccountListParams): Promise<Pagination<AccountRecord>> {
    const where: Prisma.AccountWhereInput = {
      type: type ?? { not: 'INTERNAL' },
      ...(userId !== undefined ? { userId } : {}),
      ...(status ? { status } : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.account.findMany({ where, orderBy: { id: 'asc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.account.count({ where }),
    ]);

    return createPagination(rows.map(toAccountRecord), page, pageSize, total);
  }

  async updateStatus(id: number, status: Exclude<AccountStatus, 'CLOSED'>): Promise<AccountRecord | null> {
    const { count } = await this.prisma.account.updateMany({
      where: { id, status: { not: 'CLOSED' } },
      data: { status },
    });
    return count ? this.findById(id) : null;
  }

  async closeIfZeroBalance(id: number): Promise<AccountRecord | null> {
    const { count } = await this.prisma.account.updateMany({
      where: { id, status: { not: 'CLOSED' }, balance: 0 },
      data: { status: 'CLOSED', closedAt: new Date() },
    });
    return count ? this.findById(id) : null;
  }
}
