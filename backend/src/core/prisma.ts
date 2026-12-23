import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

export function createPrisma(connectionString: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, connectionTimeoutMillis: 3000 }) });
}

let client: PrismaClient | undefined;

/** The shared client. Created on first use, after the settings have been read. */
export function prisma(): PrismaClient {
  client ??= createPrisma(process.env.DATABASE_URL ?? '');
  return client;
}
