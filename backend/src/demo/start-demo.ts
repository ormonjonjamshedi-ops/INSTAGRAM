// Runs fillDemo and says in one line how it went. The password never appears in the text.
import type { PrismaClient } from '../generated/prisma/client.js';
import { people, posts } from './demo-content.js';
import { DemoError, fillDemo } from './fill-demo.js';

/** Returns true when the demo data is in the database. Never throws: the server must work without it too. */
export async function startDemo(db: PrismaClient, password: string | undefined): Promise<boolean> {
  try {
    await fillDemo(db, password);
    console.log(`Demo data is ready: ${people.length} people, ${posts.length} posts`);
    return true;
  } catch (error) {
    // Other errors can carry parts of a query, so we show only their name and code.
    const { name, code } = error as Error & { code?: string };
    console.error(error instanceof DemoError ? error.message : `Demo data was not added: ${[name, code].filter(Boolean).join(' ')}`);
    return false;
  }
}
