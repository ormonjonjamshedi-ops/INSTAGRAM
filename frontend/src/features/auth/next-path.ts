// The page a guest wanted to see. We keep it in the address: /login?next=/p/1

/** Only addresses inside our site are allowed. Anything else becomes the home page, or your `other` address. */
export function safeNext(next: string | null, other = '/'): string {
  if (!next?.startsWith('/')) return other;

  const here = window.location.origin;
  if (!URL.canParse(next, here)) return other;
  const url = new URL(next, here);
  // "//site.com" looks like a path, but the browser would open another site.
  if (url.origin !== here || url.pathname.startsWith('//')) return other;

  return url.pathname + url.search + url.hash;
}

/** Gives the wanted page to the next step: withNext('/welcome/photo', '/p/1') is "/welcome/photo?next=%2Fp%2F1". */
export function withNext(address: string, next: string | null): string {
  return next ? `${address}?next=${encodeURIComponent(next)}` : address;
}
