import { createHash } from 'node:crypto';

export const TRANSACTION_TYPES = ['DEPOSIT', 'WITHDRAWAL', 'TRANSFER', 'REVERSAL'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export type TransactionStatus = 'COMPLETED' | 'REVERSED';
export type EntryDirection = 'DEBIT' | 'CREDIT';

export interface LedgerEntryRecord {
  id: number;
  accountId: number;
  accountNumber: string;
  accountOwnerId: number | null;
  direction: EntryDirection;
  amount: string;
  balanceAfter: string;
  createdAt: Date;
}

export interface TransactionRecord {
  id: number;
  reference: string;
  type: TransactionType;
  status: TransactionStatus;
  amount: string;
  currency: string;
  description: string | null;
  initiatedById: number;
  reversalOfId: number | null;
  reversedById: number | null;
  createdAt: Date;
  entries: LedgerEntryRecord[];
}

export interface PostingCommand {
  type: TransactionType;
  amount: string;
  currency: string;
  description: string | null;
  idempotencyKey: string | null;
  initiatedById: number;
  debitAccountId: number;
  creditAccountId: number;
  reversalOfId?: number;
}

export interface StatementLine {
  entryId: number;
  transactionId: number;
  reference: string;
  type: TransactionType;
  status: TransactionStatus;
  direction: EntryDirection;
  amount: string;
  balanceAfter: string;
  description: string | null;
  createdAt: Date;
}

export interface DateRange {
  from?: Date;
  to?: Date;
}

export interface TransactionListParams extends DateRange {
  page: number;
  pageSize: number;
  type?: TransactionType;
  accountId?: number;
  accountOwnerId?: number;
}

export class DuplicateIdempotencyKeyError extends Error {
  constructor() {
    super('Idempotency-Key duplicada');
    this.name = 'DuplicateIdempotencyKeyError';
  }
}

export const debitEntry = (transaction: TransactionRecord): LedgerEntryRecord | undefined =>
  transaction.entries.find((entry) => entry.direction === 'DEBIT');

export const creditEntry = (transaction: TransactionRecord): LedgerEntryRecord | undefined =>
  transaction.entries.find((entry) => entry.direction === 'CREDIT');

export const touchesOwner = (transaction: TransactionRecord, userId: number): boolean =>
  transaction.entries.some((entry) => entry.accountOwnerId === userId);

export const toTransactionResponse = (transaction: TransactionRecord) => ({
  id: transaction.id,
  reference: transaction.reference,
  type: transaction.type,
  status: transaction.status,
  amount: transaction.amount,
  currency: transaction.currency,
  description: transaction.description,
  initiatedById: transaction.initiatedById,
  reversalOfId: transaction.reversalOfId,
  reversedById: transaction.reversedById,
  createdAt: transaction.createdAt,
  entries: transaction.entries.map((entry) => ({
    id: entry.id,
    accountNumber: entry.accountNumber,
    direction: entry.direction,
    amount: entry.amount,
    balanceAfter: entry.balanceAfter,
  })),
});

export const postingFingerprint = (command: PostingCommand): string =>
  createHash('sha256')
    .update(
      [
        command.type,
        command.amount,
        command.currency,
        command.debitAccountId,
        command.creditAccountId,
        command.reversalOfId ?? '',
      ].join('|'),
    )
    .digest('hex');
