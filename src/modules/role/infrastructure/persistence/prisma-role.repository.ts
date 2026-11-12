import { type Prisma } from '../../../../generated/prisma/client';
import { type Database } from '../../../../database/prisma.client';
import { type Pagination, createPagination, type SoftDeleteListParams } from '../../../../shared/pagination/pagination.types';
import { type PermissionRecord, type RoleRecord } from '../../domain/role';
import { type RoleRepository } from '../../domain/role.repository';

const permissionSelect = { id: true, name: true, title: true } satisfies Prisma.PermissionSelect;

const roleInclude = {
  permissions: {
    select: { permission: { select: permissionSelect } },
    orderBy: { permission: { name: 'asc' } },
  },
} satisfies Prisma.RoleInclude;

type RoleRow = Prisma.RoleGetPayload<{ include: typeof roleInclude }>;

const toRecord = (row: RoleRow): RoleRecord => ({
  id: row.id,
  name: row.name,
  active: row.active,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
  deletedAt: row.deletedAt,
  permissions: row.permissions.map(({ permission }) => permission),
});

export class PrismaRoleRepository implements RoleRepository {
  constructor(private readonly prisma: Database) {}

  async list({ page, pageSize, search, deleted }: SoftDeleteListParams): Promise<Pagination<RoleRecord>> {
    const where: Prisma.RoleWhereInput = {
      deletedAt: deleted ? { not: null } : null,
      ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.role.findMany({
        where,
        include: roleInclude,
        orderBy: { id: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.role.count({ where }),
    ]);

    return createPagination(rows.map(toRecord), page, pageSize, total);
  }

  async findById(id: number, options: { includeDeleted?: boolean } = {}): Promise<RoleRecord | null> {
    const row = await this.prisma.role.findFirst({
      where: { id, ...(options.includeDeleted ? {} : { deletedAt: null }) },
      include: roleInclude,
    });
    return row ? toRecord(row) : null;
  }

  async findByName(name: string): Promise<RoleRecord | null> {
    const row = await this.prisma.role.findUnique({ where: { name }, include: roleInclude });
    return row ? toRecord(row) : null;
  }

  async create(data: { name: string; active: boolean; permissionIds: number[] }): Promise<RoleRecord> {
    const row = await this.prisma.role.create({
      data: {
        name: data.name,
        active: data.active,
        permissions: { create: data.permissionIds.map((permissionId) => ({ permissionId })) },
      },
      include: roleInclude,
    });
    return toRecord(row);
  }

  async update(id: number, data: { name?: string; active?: boolean }): Promise<RoleRecord> {
    return toRecord(await this.prisma.role.update({ where: { id }, data, include: roleInclude }));
  }

  async setPermissions(id: number, permissionIds: number[]): Promise<RoleRecord> {
    const row = await this.prisma.role.update({
      where: { id },
      data: {
        permissions: {
          deleteMany: {},
          create: permissionIds.map((permissionId) => ({ permissionId })),
        },
      },
      include: roleInclude,
    });
    return toRecord(row);
  }

  async softDelete(id: number): Promise<RoleRecord> {
    return toRecord(
      await this.prisma.role.update({ where: { id }, data: { deletedAt: new Date(), active: false }, include: roleInclude }),
    );
  }

  countActiveUsers(id: number): Promise<number> {
    return this.prisma.user.count({ where: { roleId: id, deletedAt: null } });
  }

  listPermissions(): Promise<PermissionRecord[]> {
    return this.prisma.permission.findMany({ select: permissionSelect, orderBy: { name: 'asc' } });
  }

  findPermissionsByNames(names: string[]): Promise<PermissionRecord[]> {
    return this.prisma.permission.findMany({ where: { name: { in: names } }, select: permissionSelect });
  }
}
