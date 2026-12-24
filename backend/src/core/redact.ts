// Hides the password and the address of the database, so they never appear in the logs.

export function redact(text: string, databaseUrl: string): string {
  let clean = text;
  for (const secret of findSecrets(databaseUrl)) {
    clean = clean.replaceAll(secret, '***');
  }

  // Prisma prints a line about the database. We do not need it.
  const lines = clean.split('\n').filter((line) => !line.startsWith('Datasource '));

  // Hide any other database address that is still in the text.
  return lines.join('\n').replace(/postgres(ql)?:\/\/\S+/g, '***');
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text; // A lone "%" cannot be decoded, so keep the text as it is.
  }
}

function findSecrets(databaseUrl: string): string[] {
  const secrets = [databaseUrl];

  if (URL.canParse(databaseUrl)) {
    const url = new URL(databaseUrl);
    const databaseName = url.pathname.slice(1); // "/lahza" -> "lahza"
    secrets.push(url.password, url.username, url.host, url.hostname, databaseName);
    // Special characters look different inside an address: "@" is written as "%40". Hide both forms.
    secrets.push(decode(url.password), decode(url.username));
  }

  // Longest first, so that a short secret does not break a longer one.
  return secrets.filter((secret) => secret !== '').sort((a, b) => b.length - a.length);
}
