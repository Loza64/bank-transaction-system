import { type AccountListParams, type AccountRecord, type AccountStatus, type AccountType } from './account';
import { type Pagination } from '../../../shared/pagination/pagination.types';

export interface AccountRepository {
  create(data: { number: string; userId: number | null; type: AccountType; currency: string }): Promise<AccountRecord>;
  findById(id: number): Promise<AccountRecord | null>;
  findByNumber(number: string): Promise<AccountRecord | null>;
  findInternalByCurrency(currency: string): Promise<AccountRecord | null>;
  list(params: AccountListParams): Promise<Pagination<AccountRecord>>;
  updateStatus(id: number, status: Exclude<AccountStatus, 'CLOSED'>): Promise<AccountRecord | null>;
  closeIfZeroBalance(id: number): Promise<AccountRecord | null>;
}
