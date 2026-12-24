// The page a guest wanted to see. We keep it in the address: /login?next=/p/1

/** Only addresses inside our site are allowed. Anything else becomes the home page. */
export function safeNext(next: string | null): string {
  if (!next?.startsWith('/')) return '/';

  const here = window.location.origin;
  if (!URL.canParse(next, here)) return '/';
  const url = new URL(next, here);
  // "//site.com" looks like a path, but the browser would open another site.
  if (url.origin !== here || url.pathname.startsWith('//')) return '/';

  return url.pathname + url.search + url.hash;
}
