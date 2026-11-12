import { type Prisma } from '../../../../generated/prisma/client';
import { type Database } from '../../../../database/prisma.client';
import { type Pagination, createPagination, type SoftDeleteListParams } from '../../../../shared/pagination/pagination.types';
import { type CreateUserData, type UpdateUserData, type UserRecord, type UserWithPassword } from '../../domain/user';
import { type UserRepository } from '../../domain/user.repository';

const userSelect = {
  id: true,
  username: true,
  name: true,
  surname: true,
  email: true,
  blocked: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  role: { select: { id: true, name: true } },
} satisfies Prisma.UserSelect;

const userWithPasswordSelect = { ...userSelect, password: true } satisfies Prisma.UserSelect;

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: Database) {}

  findById(id: number, options: { includeDeleted?: boolean } = {}): Promise<UserRecord | null> {
    return this.prisma.user.findFirst({
      where: { id, ...(options.includeDeleted ? {} : { deletedAt: null }) },
      select: userSelect,
    });
  }

  findByIdWithPassword(id: number): Promise<UserWithPassword | null> {
    return this.prisma.user.findFirst({ where: { id, deletedAt: null }, select: userWithPasswordSelect });
  }

  findByIdentifier(identifier: string): Promise<UserWithPassword | null> {
    return this.prisma.user.findFirst({
      where: { deletedAt: null, OR: [{ username: identifier }, { email: identifier }] },
      select: userWithPasswordSelect,
    });
  }

  async findTakenFields(
    fields: { username?: string; email?: string },
    excludeId?: number,
  ): Promise<('username' | 'email')[]> {
    const or: Prisma.UserWhereInput[] = [];
    if (fields.username) {
      or.push({ username: fields.username });
    }
    if (fields.email) {
      or.push({ email: fields.email });
    }
    if (!or.length) {
      return [];
    }

    const matches = await this.prisma.user.findMany({
      where: { OR: or, ...(excludeId ? { NOT: { id: excludeId } } : {}) },
      select: { username: true, email: true },
    });

    const taken = new Set<'username' | 'email'>();
    for (const match of matches) {
      if (fields.username && match.username === fields.username) {
        taken.add('username');
      }
      if (fields.email && match.email === fields.email) {
        taken.add('email');
      }
    }
    return [...taken];
  }

  async list({ page, pageSize, search, deleted }: SoftDeleteListParams): Promise<Pagination<UserRecord>> {
    const where: Prisma.UserWhereInput = {
      deletedAt: deleted ? { not: null } : null,
      ...(search
        ? {
            OR: [
              { username: { contains: search, mode: 'insensitive' } },
              { name: { contains: search, mode: 'insensitive' } },
              { surname: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: userSelect,
        orderBy: { id: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);

    return createPagination(items, page, pageSize, total);
  }

  create(data: CreateUserData): Promise<UserRecord> {
    return this.prisma.user.create({
      data: {
        username: data.username,
        name: data.name,
        surname: data.surname,
        email: data.email,
        password: data.passwordHash,
        roleId: data.roleId,
      },
      select: userSelect,
    });
  }

  update(id: number, data: UpdateUserData): Promise<UserRecord> {
    const { passwordHash, ...rest } = data;
    return this.prisma.user.update({
      where: { id },
      data: { ...rest, ...(passwordHash ? { password: passwordHash } : {}) },
      select: userSelect,
    });
  }

  softDelete(id: number): Promise<UserRecord> {
    return this.prisma.user.update({ where: { id }, data: { deletedAt: new Date() }, select: userSelect });
  }

  restore(id: number): Promise<UserRecord> {
    return this.prisma.user.update({ where: { id }, data: { deletedAt: null }, select: userSelect });
  }
}
