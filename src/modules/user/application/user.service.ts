import { assertCanGrant, hasPermission, type AuthUser } from '../../../shared/auth/auth-user';
import { DEFAULT_CUSTOMER_ROLE, PERMISSIONS } from '../../../shared/auth/permissions';
import { AppError } from '../../../shared/errors/AppError';
import { type Pagination, type SoftDeleteListParams } from '../../../shared/pagination/pagination.types';
import { encryptPass } from '../../../shared/utils/bcrypt.util';
import { type SessionRepository } from '../../auth/domain/session.repository';
import { effectivePermissions, type RoleRecord } from '../../role/domain/role';
import { type RoleRepository } from '../../role/domain/role.repository';
import { type UserRecord } from '../domain/user';
import { type UserRepository } from '../domain/user.repository';
import { type AssignRoleDto, type CreateUserDto, type UpdateUserDto, type UserSignupDto } from './user.dto';

const FIELD_LABELS = { username: 'nombre de usuario', email: 'correo' } as const;

export class UserService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly roleRepository: RoleRepository,
    private readonly sessionRepository: SessionRepository,
  ) {}

  list(params: SoftDeleteListParams): Promise<Pagination<UserRecord>> {
    return this.userRepository.list(params);
  }

  async getById(id: number): Promise<UserRecord> {
    const user = await this.userRepository.findById(id, { includeDeleted: true });
    if (!user) {
      throw new AppError('Usuario no encontrado', 404);
    }
    return user;
  }

  async create(actor: AuthUser, dto: CreateUserDto): Promise<UserRecord> {
    let role: RoleRecord;

    if (dto.roleId !== undefined) {
      if (!hasPermission(actor, PERMISSIONS.ROLES_ASSIGN)) {
        throw new AppError('Asignar un rol requiere el permiso roles:assign', 403);
      }
      role = await this.getAssignableRole(actor, dto.roleId);
    } else {
      role = await this.getDefaultCustomerRole();
    }

    return this.createWithRole(dto, role.id);
  }

  async registerCustomer(dto: UserSignupDto): Promise<UserRecord> {
    const role = await this.getDefaultCustomerRole();
    return this.createWithRole(dto, role.id);
  }

  async update(actor: AuthUser, id: number, dto: UpdateUserDto): Promise<UserRecord> {
    await this.getManageableUser(actor, id);
    await this.assertUnique({ username: dto.username, email: dto.email }, id);
    return this.userRepository.update(id, dto);
  }

  async assignRole(actor: AuthUser, id: number, dto: AssignRoleDto): Promise<UserRecord> {
    this.assertNotSelf(actor, id, 'cambiar tu propio rol');
    await this.getManageableUser(actor, id);

    const roleId = dto.roleId === null ? null : (await this.getAssignableRole(actor, dto.roleId)).id;
    return this.userRepository.update(id, { roleId });
  }

  async setBlocked(actor: AuthUser, id: number, blocked: boolean): Promise<UserRecord> {
    this.assertNotSelf(actor, id, 'bloquearte a ti mismo');
    await this.getManageableUser(actor, id);

    const user = await this.userRepository.update(id, { blocked });
    if (blocked) {
      await this.sessionRepository.revokeAllForUser(id);
    }
    return user;
  }

  async remove(actor: AuthUser, id: number): Promise<void> {
    this.assertNotSelf(actor, id, 'eliminarte a ti mismo');
    await this.getManageableUser(actor, id);

    await this.userRepository.softDelete(id);
    await this.sessionRepository.revokeAllForUser(id);
  }

  async restore(actor: AuthUser, id: number): Promise<UserRecord> {
    const user = await this.userRepository.findById(id, { includeDeleted: true });
    if (!user) {
      throw new AppError('Usuario no encontrado', 404);
    }
    if (!user.deletedAt) {
      throw new AppError('El usuario no está eliminado', 409);
    }
    await this.assertCanManage(actor, user);
    return this.userRepository.restore(id);
  }

  private async createWithRole(dto: UserSignupDto, roleId: number): Promise<UserRecord> {
    await this.assertUnique({ username: dto.username, email: dto.email });

    return this.userRepository.create({
      username: dto.username,
      name: dto.name,
      surname: dto.surname,
      email: dto.email,
      passwordHash: await encryptPass(dto.password),
      roleId,
    });
  }

  private async getManageableUser(actor: AuthUser, id: number): Promise<UserRecord> {
    const user = await this.userRepository.findById(id);
    if (!user) {
      throw new AppError('Usuario no encontrado', 404);
    }
    await this.assertCanManage(actor, user);
    return user;
  }

  private async assertCanManage(actor: AuthUser, user: UserRecord): Promise<void> {
    if (!user.role) {
      return;
    }
    const role = await this.roleRepository.findById(user.role.id, { includeDeleted: true });
    assertCanGrant(actor, effectivePermissions(role), 'No puedes administrar a un usuario con más privilegios que los tuyos');
  }

  private async getAssignableRole(actor: AuthUser, roleId: number): Promise<RoleRecord> {
    const role = await this.roleRepository.findById(roleId);
    if (!role) {
      throw new AppError('Rol no encontrado', 404);
    }
    if (!role.active) {
      throw new AppError(`El rol ${role.name} está inactivo`, 422);
    }
    assertCanGrant(actor, effectivePermissions(role), `No puedes asignar el rol ${role.name}: tiene permisos que tú no tienes`);
    return role;
  }

  private async getDefaultCustomerRole(): Promise<RoleRecord> {
    const role = await this.roleRepository.findByName(DEFAULT_CUSTOMER_ROLE);
    if (!role || role.deletedAt || !role.active) {
      throw new Error(`El rol ${DEFAULT_CUSTOMER_ROLE} no existe o está inactivo. Ejecuta el seeder (pnpm db:seed).`);
    }
    return role;
  }

  private async assertUnique(fields: { username?: string; email?: string }, excludeId?: number): Promise<void> {
    const taken = await this.userRepository.findTakenFields(fields, excludeId);
    if (taken.length) {
      throw new AppError(`Ya existe un usuario con ese ${taken.map((field) => FIELD_LABELS[field]).join(' y ')}`, 409);
    }
  }

  private assertNotSelf(actor: AuthUser, id: number, action: string): void {
    if (actor.id === id) {
      throw new AppError(`No puedes ${action}`, 422);
    }
  }
}
