const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);

function parse(url: string) {
  const u = new URL(url);
  const host = LOCAL.has(u.hostname) ? 'local' : u.hostname;
  return { local: host === 'local', params: u.searchParams, id: `${host}:${u.port || '5432'}${u.pathname}`, name: u.pathname.slice(1) };
}

/**
 * The test database is wiped before every run, so only a separate local `*_test` database is accepted.
 * Messages never contain the URL.
 */
export function assertTestDatabase(env: Record<string, string | undefined>): string {
  const url = env.TEST_DATABASE_URL;
  const refuse = (why: string): never => {
    throw new Error(`TEST_DATABASE_URL ${why}; tests were not started.`);
  };
  if (!url) return refuse('is not set');
  if (!URL.canParse(url)) return refuse('is not a database URL');
  const test = parse(url);
  if (!test.local || test.params.has('host') || test.params.has('hostaddr')) return refuse('must point to this computer');
  if (!test.name.endsWith('_test')) return refuse('must name a database ending in _test');
  if (env.DATABASE_URL && URL.canParse(env.DATABASE_URL) && parse(env.DATABASE_URL).id === test.id) {
    return refuse('is the same database as DATABASE_URL');
  }
  return url;
}
