/** Removes everything that identifies the database from tool output before it reaches the logs. */
export function redact(text: string, databaseUrl: string): string {
  const secrets = [databaseUrl];
  if (URL.canParse(databaseUrl)) {
    const u = new URL(databaseUrl);
    secrets.push(u.password, decodeURIComponent(u.password), u.username, decodeURIComponent(u.username));
    secrets.push(u.host, u.hostname, u.pathname.slice(1));
  }
  // Longest first, so a short part never splits a longer one.
  const clean = [...new Set(secrets)]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .reduce((out, secret) => out.replaceAll(secret, '***'), text);
  return clean
    .split('\n')
    .filter((line) => !line.startsWith('Datasource '))
    .join('\n')
    .replace(/postgres(ql)?:\/\/\S+/g, '***');
}
