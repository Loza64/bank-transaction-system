import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import { env } from '../shared/config/env';

export type Database = PrismaClient;

export const createPrismaClient = (connectionString: string = env.DATABASE_URL): Database =>
  new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

export const prisma = createPrismaClient();
