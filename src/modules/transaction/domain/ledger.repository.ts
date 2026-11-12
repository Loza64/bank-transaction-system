import {
  type DateRange,
  type PostingCommand,
  type StatementLine,
  type TransactionListParams,
  type TransactionRecord,
} from './transaction';
import { type Pagination } from '../../../shared/pagination/pagination.types';

export interface LedgerRepository {
  post(command: PostingCommand): Promise<TransactionRecord>;
  findById(id: number): Promise<TransactionRecord | null>;
  findByIdempotencyKey(initiatedById: number, idempotencyKey: string): Promise<TransactionRecord | null>;
  list(params: TransactionListParams): Promise<Pagination<TransactionRecord>>;
  statement(accountId: number, params: DateRange & { page: number; pageSize: number }): Promise<Pagination<StatementLine>>;
}
