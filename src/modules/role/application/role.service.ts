import { assertCanGrant, type AuthUser } from '../../../shared/auth/auth-user';
import { PROTECTED_ROLES, ROLES } from '../../../shared/auth/permissions';
import { AppError } from '../../../shared/errors/AppError';
import { type Pagination, type SoftDeleteListParams } from '../../../shared/pagination/pagination.types';
import { type PermissionRecord, type RoleRecord } from '../domain/role';
import { type RoleRepository } from '../domain/role.repository';
import { type CreateRoleDto, type SetRolePermissionsDto, type UpdateRoleDto } from './role.dto';

export class RoleService {
  constructor(private readonly roleRepository: RoleRepository) {}

  list(params: SoftDeleteListParams): Promise<Pagination<RoleRecord>> {
    return this.roleRepository.list(params);
  }

  listPermissions(): Promise<PermissionRecord[]> {
    return this.roleRepository.listPermissions();
  }

  async getById(id: number): Promise<RoleRecord> {
    const role = await this.roleRepository.findById(id);
    if (!role) {
      throw new AppError('Rol no encontrado', 404);
    }
    return role;
  }

  async create(actor: AuthUser, dto: CreateRoleDto): Promise<RoleRecord> {
    if (await this.roleRepository.findByName(dto.name)) {
      throw new AppError(`Ya existe un rol llamado ${dto.name}`, 409);
    }

    const permissions = await this.resolvePermissions(dto.permissions);
    assertCanGrant(actor, dto.permissions);

    return this.roleRepository.create({
      name: dto.name,
      active: dto.active ?? true,
      permissionIds: permissions.map((permission) => permission.id),
    });
  }

  async update(actor: AuthUser, id: number, dto: UpdateRoleDto): Promise<RoleRecord> {
    const role = await this.getManageableRole(actor, id);
    const isProtected = PROTECTED_ROLES.includes(role.name);

    if (isProtected && dto.name !== undefined && dto.name !== role.name) {
      throw new AppError(`El rol ${role.name} es del sistema y no se puede renombrar`, 422);
    }
    if (isProtected && dto.active === false) {
      throw new AppError(`El rol ${role.name} es del sistema y no se puede desactivar`, 422);
    }
    if (dto.name && dto.name !== role.name && (await this.roleRepository.findByName(dto.name))) {
      throw new AppError(`Ya existe un rol llamado ${dto.name}`, 409);
    }

    return this.roleRepository.update(id, { name: dto.name, active: dto.active });
  }

  async setPermissions(actor: AuthUser, id: number, dto: SetRolePermissionsDto): Promise<RoleRecord> {
    const role = await this.getManageableRole(actor, id);

    if (role.name === ROLES.SUPER_ADMIN) {
      throw new AppError('Los permisos de SUPER_ADMIN no se editan: siempre tiene acceso total', 422);
    }

    const permissions = await this.resolvePermissions(dto.permissions);
    assertCanGrant(actor, dto.permissions);

    return this.roleRepository.setPermissions(
      id,
      permissions.map((permission) => permission.id),
    );
  }

  async remove(actor: AuthUser, id: number): Promise<void> {
    const role = await this.getManageableRole(actor, id);

    if (PROTECTED_ROLES.includes(role.name)) {
      throw new AppError(`El rol ${role.name} es del sistema y no se puede eliminar`, 422);
    }

    const users = await this.roleRepository.countActiveUsers(id);
    if (users > 0) {
      throw new AppError(`No se puede eliminar: el rol está asignado a ${users} usuario(s)`, 409);
    }

    await this.roleRepository.softDelete(id);
  }

  private async getManageableRole(actor: AuthUser, id: number): Promise<RoleRecord> {
    const role = await this.getById(id);
    assertCanGrant(
      actor,
      role.permissions.map((permission) => permission.name),
      'No puedes modificar un rol con más privilegios que los tuyos',
    );
    return role;
  }

  private async resolvePermissions(names: string[]): Promise<PermissionRecord[]> {
    const found = await this.roleRepository.findPermissionsByNames(names);

    if (found.length !== names.length) {
      const known = new Set(found.map((permission) => permission.name));
      const unknown = names.filter((name) => !known.has(name));
      throw new AppError(`Permisos inexistentes: ${unknown.join(', ')}`, 422);
    }

    return found;
  }
}
