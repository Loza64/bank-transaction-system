import { type Pagination, type SoftDeleteListParams } from '../../../shared/pagination/pagination.types';
import { type CreateUserData, type UpdateUserData, type UserRecord, type UserWithPassword } from './user';

export interface UserRepository {
  findById(id: number, options?: { includeDeleted?: boolean }): Promise<UserRecord | null>;
  findByIdWithPassword(id: number): Promise<UserWithPassword | null>;
  findByIdentifier(identifier: string): Promise<UserWithPassword | null>;
  findTakenFields(fields: { username?: string; email?: string }, excludeId?: number): Promise<('username' | 'email')[]>;
  list(params: SoftDeleteListParams): Promise<Pagination<UserRecord>>;
  create(data: CreateUserData): Promise<UserRecord>;
  update(id: number, data: UpdateUserData): Promise<UserRecord>;
  softDelete(id: number): Promise<UserRecord>;
  restore(id: number): Promise<UserRecord>;
}
