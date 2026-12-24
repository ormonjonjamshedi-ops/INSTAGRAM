// The connection to the database.
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

export function createPrisma(connectionString: string): PrismaClient {
  const adapter = new PrismaPg({ connectionString, connectionTimeoutMillis: 3000 });
  return new PrismaClient({ adapter });
}

let client: PrismaClient | undefined;

/** Gives everyone the same connection. The first call creates it. */
export function prisma(): PrismaClient {
  if (!client) {
    client = createPrisma(process.env.DATABASE_URL ?? '');
  }
  return client;
}
