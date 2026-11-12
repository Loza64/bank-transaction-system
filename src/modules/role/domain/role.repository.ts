import { type Pagination, type SoftDeleteListParams } from '../../../shared/pagination/pagination.types';
import { type PermissionRecord, type RoleRecord } from './role';

export interface RoleRepository {
  list(params: SoftDeleteListParams): Promise<Pagination<RoleRecord>>;
  findById(id: number, options?: { includeDeleted?: boolean }): Promise<RoleRecord | null>;
  findByName(name: string): Promise<RoleRecord | null>;
  create(data: { name: string; active: boolean; permissionIds: number[] }): Promise<RoleRecord>;
  update(id: number, data: { name?: string; active?: boolean }): Promise<RoleRecord>;
  setPermissions(id: number, permissionIds: number[]): Promise<RoleRecord>;
  softDelete(id: number): Promise<RoleRecord>;
  countActiveUsers(id: number): Promise<number>;
  listPermissions(): Promise<PermissionRecord[]>;
  findPermissionsByNames(names: string[]): Promise<PermissionRecord[]>;
}
