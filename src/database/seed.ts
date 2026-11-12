/* eslint-disable no-console -- script de CLI: la salida por consola es su interfaz */
import { isEmail, isStrongPassword } from 'class-validator';
import { generateAccountNumber } from '../modules/account/domain/account';
import {
  ALL_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_TITLES,
  ROLES,
  type SystemRole,
} from '../shared/auth/permissions';
import { env } from '../shared/config/env';
import { encryptPass } from '../shared/utils/bcrypt.util';
import { createPrismaClient, type Database } from './prisma.client';

const requireEnv = (name: string): string => {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Falta la variable de entorno ${name}`);
  }
  return value;
};

const seedPermissions = async (prisma: Database): Promise<Map<string, number>> => {
  for (const name of ALL_PERMISSIONS) {
    await prisma.permission.upsert({
      where: { name },
      create: { name, title: PERMISSION_TITLES[name] },
      update: { title: PERMISSION_TITLES[name] },
    });
  }

  const removed = await prisma.permission.deleteMany({ where: { name: { notIn: [...ALL_PERMISSIONS] } } });
  const permissions = await prisma.permission.findMany({ select: { id: true, name: true } });

  console.log(`✔ Permisos: ${permissions.length} sincronizados${removed.count ? `, ${removed.count} obsoletos eliminados` : ''}`);
  return new Map(permissions.map((permission) => [permission.name, permission.id]));
};

const seedRoles = async (prisma: Database, permissionIds: Map<string, number>): Promise<void> => {
  const idsFor = (role: SystemRole): { permissionId: number }[] =>
    DEFAULT_ROLE_PERMISSIONS[role].map((name) => {
      const permissionId = permissionIds.get(name);
      if (permissionId === undefined) {
        throw new Error(`Permiso ${name} no sincronizado`);
      }
      return { permissionId };
    });

  for (const name of Object.values(ROLES)) {
    const existing = await prisma.role.findUnique({ where: { name } });

    if (!existing) {
      await prisma.role.create({ data: { name, permissions: { create: idsFor(name) } } });
      console.log(`✔ Rol ${name} creado (${DEFAULT_ROLE_PERMISSIONS[name].length} permisos)`);
    } else if (name === ROLES.SUPER_ADMIN) {
      await prisma.role.update({
        where: { id: existing.id },
        data: { active: true, deletedAt: null, permissions: { deleteMany: {}, create: idsFor(name) } },
      });
      console.log(`✔ Rol ${name} resincronizado con todos los permisos`);
    } else {
      console.log(`• Rol ${name} ya existe: se conservan sus permisos actuales`);
    }
  }
};

const seedVaults = async (prisma: Database): Promise<void> => {
  const currencies = (process.env.SEED_CURRENCIES ?? 'USD')
    .split(',')
    .map((currency) => currency.trim().toUpperCase())
    .filter(Boolean);

  for (const currency of currencies) {
    if (!/^[A-Z]{3}$/.test(currency)) {
      throw new Error(`SEED_CURRENCIES contiene un código inválido: ${currency}`);
    }

    const vault = await prisma.account.findFirst({ where: { type: 'INTERNAL', currency } });
    if (vault) {
      console.log(`• Bóveda ${currency} ya existe (${vault.number})`);
      continue;
    }

    const created = await prisma.account.create({
      data: { number: generateAccountNumber(), type: 'INTERNAL', currency, userId: null },
    });
    console.log(`✔ Bóveda interna ${currency} creada (${created.number})`);
  }
};

const seedSuperAdmin = async (prisma: Database): Promise<void> => {
  const username = requireEnv('SEED_SUPER_ADMIN_USERNAME').toLowerCase();
  const email = requireEnv('SEED_SUPER_ADMIN_EMAIL').toLowerCase();
  const password = requireEnv('SEED_SUPER_ADMIN_PASSWORD');

  const existing = await prisma.user.findFirst({ where: { OR: [{ username }, { email }] } });
  if (existing) {
    console.log(`• Usuario ${existing.username} ya existe: no se modifica`);
    return;
  }

  if (!isEmail(email)) {
    throw new Error('SEED_SUPER_ADMIN_EMAIL no es un correo válido');
  }
  if (!isStrongPassword(password, { minLength: 12, minLowercase: 1, minUppercase: 1, minNumbers: 1, minSymbols: 1 })) {
    throw new Error('SEED_SUPER_ADMIN_PASSWORD debe tener 12+ caracteres con mayúscula, minúscula, número y símbolo');
  }

  const role = await prisma.role.findUniqueOrThrow({ where: { name: ROLES.SUPER_ADMIN } });
  await prisma.user.create({
    data: {
      username,
      email,
      name: 'Super',
      surname: 'Administrador',
      password: await encryptPass(password),
      roleId: role.id,
    },
  });
  console.log(`✔ Super administrador "${username}" creado. Cambia su contraseña tras el primer login.`);
};

const main = async (): Promise<void> => {
  if (!env.DATABASE_URL) {
    throw new Error('Configura POSTGRES_USER, POSTGRES_PASSWORD y POSTGRES_DB (o DATABASE_URL)');
  }
  const prisma = createPrismaClient(env.DATABASE_URL);

  try {
    const permissionIds = await seedPermissions(prisma);
    await seedRoles(prisma, permissionIds);
    await seedVaults(prisma);
    await seedSuperAdmin(prisma);
    console.log('Seed completado.');
  } finally {
    await prisma.$disconnect();
  }
};

main().catch((err: unknown) => {
  console.error('✖ Seed falló:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
