import { Client } from 'pg';
import { describe, expect, it } from 'vitest';
import { assertTestDatabase } from './support/test-database.js';

const main = 'postgresql://u:p@localhost:5432/lahza';

describe('test database guard', () => {
  it('[001-AC30] tests run in the test database', async () => {
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    const { rows } = await client.query<{ name: string }>('SELECT current_database() AS name');
    await client.end();
    expect(rows[0]?.name).toMatch(/_test$/);
  });

  it.each([
    ['missing', undefined],
    ['the main database', main],
    ['the main database written differently', 'postgresql://x:y@127.0.0.1/lahza'],
    ['remote', 'postgresql://u:p@db.example.com/lahza_test'],
    ['redirected by a host parameter', 'postgresql://u:p@localhost/lahza_test?host=db.example.com'],
    ['not named *_test', 'postgresql://u:p@localhost/other'],
    ['not a URL', 'lahza_test'],
  ])('[001-AC31] refuses a test database that is %s', (_, url) => {
    expect(() => assertTestDatabase({ DATABASE_URL: main, TEST_DATABASE_URL: url })).toThrow(/TEST_DATABASE_URL/);
  });

  it('[001-AC31] refuses when both settings name the same *_test database', () => {
    const env = {
      DATABASE_URL: 'postgresql://u:p@localhost:5432/lahza_test',
      TEST_DATABASE_URL: 'postgresql://x:y@127.0.0.1/lahza_test',
    };
    expect(() => assertTestDatabase(env)).toThrow('is the same database as DATABASE_URL');
  });

  it('[001-AC31] accepts a separate local *_test database', () => {
    const url = 'postgresql://u:p@localhost:5432/lahza_test';
    expect(assertTestDatabase({ DATABASE_URL: main, TEST_DATABASE_URL: url })).toBe(url);
  });
});
